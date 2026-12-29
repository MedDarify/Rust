package app.suture.schedule;

import static app.suture.common.Db.with;

import app.suture.common.Db;
import app.suture.common.Outbox;
import app.suture.common.Problem;
import app.suture.common.Store;
import app.suture.core.Clock;
import app.suture.proto.Appointment;
import app.suture.proto.Clinic;
import app.suture.proto.ClinicFile;
import app.suture.proto.ClinicNumbers;
import app.suture.proto.ClosedDay;
import app.suture.proto.Find;
import app.suture.proto.Flow;
import app.suture.proto.HeatCell;
import app.suture.proto.Load;
import app.suture.proto.LoadDay;
import app.suture.proto.Pulse;
import app.suture.proto.Room;
import app.suture.proto.Slice;
import app.suture.schedule.Tables.ClinicRow;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** The clinics, their rooms, and every number about how days went. */
@Component
class Clinics {
  private static final String CLINIC = "SELECT id, name, address, phone, opens, closes, slug FROM clinic";
  private static final String NUMBERS = """
      SELECT c.id AS clinic_id, count(b.id) AS booked, count(*) FILTER (WHERE b.status = 'DONE') AS seen,
        count(*) FILTER (WHERE b.status = 'NO_SHOW') AS no_shows, count(*) FILTER (WHERE b.status = 'CANCELLED') AS cancelled, count(*) FILTER (WHERE b.status = 'LEFT') AS left_early,
        coalesce(avg(extract(epoch FROM b.roomed_at - b.arrived_at) / 60) FILTER (WHERE b.status = 'DONE'), 0) AS wait,
        coalesce(avg((b.roomed_at <= b.starts_at + interval '15 minutes')::int) FILTER (WHERE b.status = 'DONE'), 0) AS on_time,
        coalesce(sum(b.minutes) FILTER (WHERE b.status = 'DONE'), 0)::float8 / greatest(1, (SELECT count(*) FROM room r WHERE r.clinic_id = c.id) * (c.closes - c.opens) * (CAST(:to AS date) - CAST(:from AS date) + 1)) AS room_use,
        (SELECT count(*) FROM staff s WHERE s.clinic_id = c.id AND s.role = 'PROVIDER' AND s.active) AS providers
      FROM clinic c LEFT JOIN booking b ON b.clinic_id = c.id AND b.day BETWEEN :from AND :to
      WHERE CAST(:clinic AS uuid) IS NULL OR c.id = :clinic GROUP BY c.id ORDER BY c.place, c.name""";

  private final Db db;
  private final Store store;
  private final Outbox outbox;
  private final Bookings bookings;

  Clinics(Db db, Store store, Outbox outbox, Bookings bookings) {
    this.db = db;
    this.store = store;
    this.outbox = outbox;
    this.bookings = bookings;
  }

  /** A stretch of days that ends today at the latest, and the same length before it. */
  record Span(LocalDate from, LocalDate to) {
    static Span of(Find q) {
      var today = Clock.today();
      var to = q.getTo().isEmpty() ? today : Problem.day(q.getTo(), "to");
      var from = q.getFrom().isEmpty() ? to.minusDays(29) : Problem.day(q.getFrom(), "from");
      if (from.isAfter(to)) throw Problem.wrong("The first day has to come before the last.", "from");
      return new Span(from, to.isAfter(today) && !from.isAfter(today) ? today : to);
    }

    Span before() {
      // A whole month compares with the whole month before it.
      if (from.getDayOfMonth() == 1 && to.plusDays(1).getDayOfMonth() == 1) return new Span(from.minusMonths(1), from.minusDays(1));
      return new Span(from.minusDays(ChronoUnit.DAYS.between(from, to) + 1), from.minusDays(1));
    }
  }

  List<Clinic> all() {
    return db.list(Clinic.getDefaultInstance(), CLINIC + " ORDER BY place, name", with());
  }

  private List<ClinicNumbers> numbers(Span span, UUID clinic) {
    return db.list(ClinicNumbers.getDefaultInstance(), NUMBERS, with("from", span.from(), "to", span.to(), "clinic", clinic));
  }

  ClinicFile file(Find q) {
    var id = Problem.id(q.getClinicId(), "clinic");
    var clinic = db.one(Clinic.getDefaultInstance(), CLINIC + " WHERE id = :id", with("id", id)).orElseThrow(() -> Problem.gone("clinic"));
    var span = Span.of(q);
    var today = with("clinic", id, "today", Clock.today());
    return ClinicFile.newBuilder().setClinic(clinic)
        .addAllRooms(db.list(Room.getDefaultInstance(), """
            SELECT r.id, r.clinic_id, r.name, r.kind, b.patient_name, s.name AS staff_name, b.roomed_at AS since, b.id AS appointment_id,
              CASE WHEN b.id IS NOT NULL THEN 'BUSY' WHEN EXISTS (SELECT 1 FROM booking x WHERE x.room_id = r.id AND x.finished_at > now() - interval '7 minutes') THEN 'CLEANING' ELSE 'FREE' END AS state
            FROM room r LEFT JOIN booking b ON b.room_id = r.id AND b.status = 'IN_ROOM' LEFT JOIN staff s ON s.id = b.staff_id
            WHERE r.clinic_id = :clinic ORDER BY r.place""", today))
        .addAllClosed(db.list(ClosedDay.getDefaultInstance(), "SELECT id, clinic_id, day, reason FROM closed_day WHERE clinic_id = :clinic AND day >= :today ORDER BY day", today))
        .addAllQueue(db.list(Appointment.getDefaultInstance(), Bookings.VIEW + "WHERE b.clinic_id = :clinic AND b.day = :today AND b.status = 'ARRIVED' ORDER BY b.arrived_at", today))
        .addAllStaff(bookings.staffOf(Clock.today(), id, false))
        .setNow(numbers(span, id).getFirst()).setBefore(numbers(span.before(), id).getFirst())
        .addAllHours(db.list(Slice.getDefaultInstance(), """
            SELECT extract(hour FROM b.starts_at AT TIME ZONE :zone)::int AS key, count(*)::float8 / count(DISTINCT b.day) AS value,
              coalesce(avg(extract(epoch FROM b.roomed_at - b.arrived_at) / 60), 0) AS other
            FROM booking b WHERE b.clinic_id = :clinic AND b.status = 'DONE' AND b.day BETWEEN :from AND :to GROUP BY 1 ORDER BY 1""",
            with("clinic", id, "from", span.from(), "to", span.to(), "zone", Clock.zone().getId())))
        .build();
  }

  private static final int DAY = 24 * 60;

  @Transactional
  public Clinic save(Clinic q) {
    boolean fresh = q.getId().isEmpty();
    var c = fresh ? new ClinicRow() : store.need(ClinicRow.class, q.getId(), "clinic");
    c.name = Problem.need(q.getName(), 60, "a name for the clinic", "name");
    c.address = Problem.most(q.getAddress(), 160, "address");
    c.phone = Problem.most(q.getPhone(), 40, "phone");
    if (q.getOpens() < 0 || q.getCloses() > DAY || q.getCloses() - q.getOpens() < 60) throw Problem.wrong("The clinic has to close at least an hour after it opens.", "closes");
    c.opens = q.getOpens();
    c.closes = q.getCloses();
    if (fresh) {
      c.slug = c.id.toString().substring(0, 8);
      c.place = (int) db.number("SELECT count(*) FROM clinic", with());
      store.add(c);
    }
    store.flush();
    if (fresh) {
      for (int i = 1; i <= 4; i++) room(c.id, i < 4 ? "Room " + i : "Lab", i < 4 ? "EXAM" : "LAB", i);
    }
    outbox.log((fresh ? "Opened the clinic " : "Changed the clinic ") + c.name, "locations/" + c.id);
    return db.one(Clinic.getDefaultInstance(), CLINIC + " WHERE id = :id", with("id", c.id)).orElseThrow();
  }

  void room(UUID clinic, String name, String kind, int place) {
    db.run("INSERT INTO room (id, clinic_id, name, kind, place) VALUES (:id, :clinic, :name, :kind, :place)", with("id", UUID.randomUUID(), "clinic", clinic, "name", name, "kind", kind, "place", place));
  }

  @Transactional
  public void close(ClosedDay q) {
    var day = Problem.day(q.getDay(), "day");
    var c = store.need(ClinicRow.class, q.getClinicId(), "clinic");
    if (day.isBefore(Clock.today())) throw Problem.wrong("Pick a day that is still to come.", "day");
    long booked = db.number("SELECT count(*) FROM booking WHERE clinic_id = :clinic AND day = :day AND status = 'BOOKED'", with("clinic", c.id, "day", day));
    if (booked > 0) throw Problem.wrong(app.suture.core.Text.plural(booked, "visit is", "visits are") + " booked on this day. Move them first.", "day");
    db.run("INSERT INTO closed_day (id, clinic_id, day, reason) VALUES (:id, :clinic, :day, :reason) ON CONFLICT (clinic_id, day) DO UPDATE SET reason = excluded.reason",
        with("id", UUID.randomUUID(), "clinic", c.id, "day", day, "reason", Problem.need(q.getReason(), 100, "a reason", "reason")));
    outbox.log("Closed " + c.name + " on " + app.suture.core.Text.day(day), "locations/" + c.id);
  }

  @Transactional
  public void reopen(String id) {
    db.run("DELETE FROM closed_day WHERE id = :id", with("id", Problem.id(id, "closed day")));
  }

  Flow flow(Find q) {
    var span = Span.of(q);
    var values = with("from", span.from(), "to", span.to(), "clinic", Bookings.idOrAll(q.getClinicId()));
    var where = " FROM booking b WHERE b.day BETWEEN :from AND :to AND (CAST(:clinic AS uuid) IS NULL OR b.clinic_id = :clinic)";
    return db.one(Flow.getDefaultInstance(), """
        SELECT count(*) AS booked, count(*) FILTER (WHERE status IN ('ARRIVED', 'IN_ROOM', 'DONE', 'LEFT')) AS arrived, count(*) FILTER (WHERE status = 'NO_SHOW') AS no_show,
          count(*) FILTER (WHERE status = 'CANCELLED') AS cancelled, count(*) FILTER (WHERE status = 'DONE') AS seen, count(*) FILTER (WHERE status = 'LEFT') AS left_early,
          count(*) FILTER (WHERE again) AS booked_again, coalesce(avg(day - booked_on), 0) AS days_ahead,
          coalesce(avg(extract(epoch FROM roomed_at - arrived_at) / 60) FILTER (WHERE status = 'DONE'), 0) AS wait,
          coalesce(avg(extract(epoch FROM finished_at - roomed_at) / 60) FILTER (WHERE status = 'DONE'), 0) AS minutes,
          count(*) FILTER (WHERE status = 'DONE' AND EXISTS (SELECT 1 FROM booking n WHERE n.patient_id = b.patient_id AND n.starts_at > b.starts_at AND n.status IN ('BOOKED', 'DONE'))) AS follow_up""" + where, values).orElseThrow().toBuilder()
        .addAllSources(db.list(Slice.getDefaultInstance(), "SELECT source AS key, count(*) AS value" + where + " GROUP BY 1 ORDER BY 2 DESC", values))
        .addAllKinds(db.list(Slice.getDefaultInstance(), "SELECT kind AS key, count(*) AS value" + where + " AND status = 'DONE' GROUP BY 1 ORDER BY 2 DESC", values)).build();
  }

  Pulse pulse(Find q) {
    var span = Span.of(q);
    var clinic = Bookings.idOrAll(q.getClinicId());
    var values = with("from", span.from(), "to", span.to(), "clinic", clinic, "today", Clock.today(), "zone", Clock.zone().getId());
    var mine = " AND (CAST(:clinic AS uuid) IS NULL OR b.clinic_id = :clinic)";
    return Pulse.newBuilder().addAllClinics(numbers(span, clinic)).addAllBefore(numbers(span.before(), clinic))
        .addAllHeat(db.list(HeatCell.getDefaultInstance(), "SELECT extract(isodow FROM b.day)::int AS weekday, extract(hour FROM b.starts_at AT TIME ZONE :zone)::int AS hour, avg(extract(epoch FROM b.roomed_at - b.arrived_at) / 60) AS wait, count(*) AS visits FROM booking b WHERE b.status = 'DONE' AND b.day BETWEEN :from AND :to" + mine + " GROUP BY 1, 2 ORDER BY 1, 2", values))
        // Half a year, so one odd week doesn't look like a habit.
        .addAllNoShowDays(db.list(Slice.getDefaultInstance(), "SELECT extract(isodow FROM b.day)::int AS key, avg((b.status = 'NO_SHOW')::int) AS value, count(*) AS other FROM booking b WHERE b.day BETWEEN CAST(:to AS date) - 180 AND CAST(:to AS date) AND b.day < :today AND b.status <> 'CANCELLED'" + mine + " GROUP BY 1 ORDER BY 1", values))
        .addAllTrend(db.list(Slice.getDefaultInstance(), "SELECT to_char(b.day, 'YYYY-MM') AS key, count(*) FILTER (WHERE b.status = 'DONE') AS value, count(*) FILTER (WHERE b.status = 'NO_SHOW') AS other FROM booking b WHERE b.day <= :to" + mine + " GROUP BY 1 ORDER BY 1", values))
        .setBookedToday((int) db.number("SELECT count(*) FROM booking b WHERE b.day = :today AND b.status <> 'CANCELLED'" + mine, values))
        .setSeenToday((int) db.number("SELECT count(*) FROM booking b WHERE b.day = :today AND b.status = 'DONE'" + mine, values))
        .setWaitToday(db.decimal("SELECT coalesce(avg(extract(epoch FROM b.roomed_at - b.arrived_at) / 60), 0) FROM booking b WHERE b.day = :today AND b.roomed_at IS NOT NULL" + mine, values))
        .addAllLate(bookings.staffOf(Clock.today(), clinic, true).stream().filter(s -> s.getLate() > 15).toList()).build();
  }

  /** The next days against what is usual for such a weekday. The range is one standard deviation wide on each side. */
  Load load(Find q) {
    var today = Clock.today();
    return Load.newBuilder().addAllDays(db.list(LoadDay.getDefaultInstance(), """
        WITH past AS (
          SELECT clinic_id, day, extract(isodow FROM day) AS weekday, count(*) AS n FROM booking
          WHERE day BETWEEN CAST(:today AS date) - 70 AND CAST(:today AS date) - 1 AND status <> 'CANCELLED' GROUP BY 1, 2
        ), usual AS (SELECT clinic_id, weekday, avg(n) AS n, coalesce(stddev_samp(n), 0) AS spread FROM past GROUP BY 1, 2)
        SELECT d::date AS day, c.id AS clinic_id,
          (SELECT count(*) FROM booking b WHERE b.day = d AND b.clinic_id = c.id AND b.status <> 'CANCELLED') AS booked,
          (SELECT coalesce(sum((h.to_min - h.from_min - 40) / 28), 0) FROM shift h WHERE h.day = d AND h.clinic_id = c.id AND h.role = 'PROVIDER' AND h.staff_id IS NOT NULL) AS capacity,
          round(coalesce(u.n, 0)) AS usual, round(greatest(0, coalesce(u.n - u.spread, 0))) AS low, round(coalesce(u.n + u.spread, 0)) AS high
        FROM generate_series(CAST(:today AS date) + 1, CAST(:today AS date) + 14, interval '1 day') d CROSS JOIN clinic c
        LEFT JOIN usual u ON u.clinic_id = c.id AND u.weekday = extract(isodow FROM d)
        WHERE CAST(:clinic AS uuid) IS NULL OR c.id = :clinic ORDER BY 1, c.place""", with("today", today, "clinic", Bookings.idOrAll(q.getClinicId())))).build();
  }
}
