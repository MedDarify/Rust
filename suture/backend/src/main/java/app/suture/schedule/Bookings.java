package app.suture.schedule;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import app.suture.common.Db;
import static app.suture.common.Db.with;
import app.suture.common.Outbox;
import app.suture.common.Problem;
import app.suture.common.Store;
import app.suture.core.Clock;
import app.suture.core.FreeTime;
import app.suture.core.FreeTime.Span;
import app.suture.core.Prices;
import app.suture.core.Text;
import app.suture.proto.Appointment;
import app.suture.proto.BookRequest;
import app.suture.proto.Calendar;
import app.suture.proto.ClosedDay;
import app.suture.proto.Day;
import app.suture.proto.FillPlan;
import app.suture.proto.FillRequest;
import app.suture.proto.FillStep;
import app.suture.proto.Find;
import app.suture.proto.Month;
import app.suture.proto.MoveRequest;
import app.suture.proto.Slot;
import app.suture.proto.SlotRequest;
import app.suture.proto.Slots;
import app.suture.proto.StaffDay;
import app.suture.proto.StatusChange;
import app.suture.proto.Waiting;
import app.suture.proto.WaitingRow;
import app.suture.schedule.Tables.BookingRow;
import app.suture.schedule.Tables.StaffRow;
import app.suture.schedule.Tables.WaitingTableRow;

/** The calendar: who comes when, and how the day goes. */
@Component
class Bookings {
  static final String VIEW = """
      SELECT b.id, b.patient_id, b.patient_name, b.patient_phone, b.staff_id, s.name AS staff_name, b.clinic_id, c.name AS clinic_name,
             b.starts_at, b.minutes, b.kind, b.reason, b.status, b.source, b.arrived_at, b.roomed_at, b.finished_at, r.name AS room, b.note, b.version
      FROM booking b JOIN staff s ON s.id = b.staff_id JOIN clinic c ON c.id = b.clinic_id LEFT JOIN room r ON r.id = b.room_id
      """;
  private static final Set<String> SOURCES = Set.of("PHONE", "ONLINE", "REFERRAL", "WALK_IN");
  private static final int GRID = 10;
  private static final String TAKEN = "Someone just took this time. Pick another one.";

  private final Db db;
  private final Store store;
  private final Outbox outbox;

  Bookings(Db db, Store store, Outbox outbox) {
    this.db = db;
    this.store = store;
    this.outbox = outbox;
  }

  /** An id for a query, or null for "all of them". */
  static UUID idOrAll(String id) {
    return id.isEmpty() ? null : Problem.id(id, "filter");
  }

  Appointment show(UUID id) {
    return db.one(Appointment.getDefaultInstance(), VIEW + "WHERE b.id = :id", with("id", id))
        .orElseThrow(() -> Problem.gone("appointment"));
  }

  Calendar calendar(Find q) {
    var from = Problem.day(q.getFrom(), "from");
    var to = q.getTo().isEmpty() ? from : Problem.day(q.getTo(), "to");
    if (from.plusDays(45).isBefore(to))
      throw Problem.wrong("Pick at most 45 days.", "to");
    var values = with("from", from, "to", to, "clinic", idOrAll(q.getClinicId()), "staff", idOrAll(q.getStaffId()));
    return Calendar.newBuilder()
        .addAllAppointments(db.list(Appointment.getDefaultInstance(),
            VIEW + """
                WHERE b.day BETWEEN :from AND :to AND (CAST(:clinic AS uuid) IS NULL OR b.clinic_id = :clinic) AND (CAST(:staff AS uuid) IS NULL OR b.staff_id = :staff)
                ORDER BY b.starts_at, s.name""",
            values))
        .addAllStaff(from.equals(to) ? staffOf(from, idOrAll(q.getClinicId()), true) : List.of())
        .addAllClosed(db.list(ClosedDay.getDefaultInstance(),
            "SELECT id, clinic_id, day, reason FROM closed_day WHERE day BETWEEN :from AND :to AND (CAST(:clinic AS uuid) IS NULL OR clinic_id = :clinic)",
            values))
        .build();
  }

  /** Everybody with a shift that day, and how far behind they are. */
  List<StaffDay> staffOf(LocalDate day, UUID clinic, boolean providersOnly) {
    return db.list(StaffDay.getDefaultInstance(),
        """
            SELECT s.id, s.name, s.title, h.clinic_id, h.from_min AS "from", h.to_min AS "to",
              EXISTS (SELECT 1 FROM time_off t WHERE t.staff_id = s.id AND t.status = 'YES' AND :day BETWEEN t.from_day AND t.to_day) AS off,
              (SELECT count(*) FROM booking b WHERE b.staff_id = s.id AND b.day = :day AND b.status <> 'CANCELLED') AS booked,
              (SELECT count(*) FROM booking b WHERE b.staff_id = s.id AND b.day = :day AND b.status = 'DONE') AS done,
              (SELECT greatest(0, coalesce(max(extract(epoch FROM now() - b.starts_at) / 60), 0)) FROM booking b WHERE b.staff_id = s.id AND b.day = :day AND b.day = :today AND b.status = 'ARRIVED') AS late
            FROM shift h JOIN staff s ON s.id = h.staff_id
            WHERE h.day = :day AND (CAST(:clinic AS uuid) IS NULL OR h.clinic_id = :clinic) AND (s.role = 'PROVIDER' OR NOT :only) AND s.active
            ORDER BY h.clinic_id, s.role DESC, s.name""",
        with("day", day, "today", Clock.today(), "clinic", clinic, "only", providersOnly));
  }

  Month month(Find q) {
    var first = Problem.day(q.getFrom(), "from").withDayOfMonth(1);
    return Month.newBuilder().addAllDays(db.list(Day.getDefaultInstance(),
        """
            SELECT d::date AS day,
              (SELECT count(*) FROM booking b WHERE b.day = d AND b.status <> 'CANCELLED' AND (CAST(:clinic AS uuid) IS NULL OR b.clinic_id = :clinic) AND (CAST(:staff AS uuid) IS NULL OR b.staff_id = :staff)) AS booked,
              (SELECT count(*) FROM booking b WHERE b.day = d AND b.status = 'NO_SHOW' AND (CAST(:clinic AS uuid) IS NULL OR b.clinic_id = :clinic) AND (CAST(:staff AS uuid) IS NULL OR b.staff_id = :staff)) AS no_shows,
              (SELECT coalesce(sum((h.to_min - h.from_min - 40) / 28), 0) FROM shift h WHERE h.day = d AND h.role = 'PROVIDER' AND h.staff_id IS NOT NULL AND (CAST(:clinic AS uuid) IS NULL OR h.clinic_id = :clinic) AND (CAST(:staff AS uuid) IS NULL OR h.staff_id = :staff)) AS capacity,
              EXISTS (SELECT 1 FROM closed_day x WHERE x.day = d AND x.clinic_id = :clinic) AS closed
            FROM generate_series(CAST(:from AS date), CAST(:from AS date) + interval '1 month - 1 day', interval '1 day') d ORDER BY d""",
        with("from", first, "clinic", idOrAll(q.getClinicId()), "staff", idOrAll(q.getStaffId())))).build();
  }

  Calendar forPatient(String id) {
    return Calendar.newBuilder().addAllAppointments(db.list(Appointment.getDefaultInstance(),
        VIEW + "WHERE b.patient_id = :id ORDER BY b.starts_at DESC LIMIT 60", with("id", Problem.id(id, "patient"))))
        .build();
  }

  private record Busy(UUID staff, Span span) {
  }

  /**
   * The free times of a day. When the day is full, the next one with a free time
   * is named.
   */
  Slots slots(SlotRequest q) {
    var day = Problem.day(q.getFrom(), "day");
    int minutes = Math.clamp(q.getMinutes(), 10, 240);
    var out = Slots.newBuilder().setDay(day.toString()).addAllSlots(
        freeOn(day, idOrAll(q.getClinicId()), idOrAll(q.getStaffId()), minutes, idOrAll(q.getAppointmentId())));
    for (int i = 1; out.getNextDay().isEmpty() && i <= 21; i++) {
      var next = day.plusDays(i);
      if (!freeOn(next, idOrAll(q.getClinicId()), idOrAll(q.getStaffId()), minutes, null).isEmpty())
        out.setNextDay(next.toString());
    }
    return out.build();
  }

  private List<Slot> freeOn(LocalDate day, UUID clinic, UUID staff, int minutes, UUID without) {
    if (day.isBefore(Clock.today()))
      return List.of();
    var values = with("day", day, "clinic", clinic, "staff", staff, "without", without);
    var busy = db.rows(
        "SELECT staff_id, starts_at, minutes FROM booking WHERE day = :day AND status IN ('BOOKED', 'ARRIVED', 'IN_ROOM', 'DONE') AND (CAST(:without AS uuid) IS NULL OR id <> :without)",
        values, (rs, n) -> {
          int at = Clock.minuteOf(rs.getTimestamp("starts_at").toInstant());
          return new Busy(rs.getObject("staff_id", UUID.class), new Span(at, at + rs.getInt("minutes")));
        });
    int soon = day.equals(Clock.today()) ? Clock.minuteOf(Instant.now()) + 5 : 0;
    var out = new ArrayList<Slot>();
    db.rows(
        """
            SELECT s.id, s.name, h.from_min, h.to_min FROM shift h JOIN staff s ON s.id = h.staff_id
            WHERE h.day = :day AND h.role = 'PROVIDER' AND s.active AND (CAST(:clinic AS uuid) IS NULL OR h.clinic_id = :clinic) AND (CAST(:staff AS uuid) IS NULL OR s.id = :staff)
              AND NOT EXISTS (SELECT 1 FROM closed_day x WHERE x.day = :day AND x.clinic_id = h.clinic_id)
              AND NOT EXISTS (SELECT 1 FROM time_off t WHERE t.staff_id = s.id AND t.status = 'YES' AND :day BETWEEN t.from_day AND t.to_day)
            ORDER BY s.name""",
        values, (rs, n) -> {
          var id = rs.getObject("id", UUID.class);
          var mine = busy.stream().filter(b -> b.staff().equals(id)).map(Busy::span).toList();
          for (int at : FreeTime.starts(new Span(rs.getInt("from_min"), rs.getInt("to_min")), mine, minutes, GRID,
              soon)) {
            out.add(Slot.newBuilder().setStaffId(id.toString()).setStaffName(rs.getString("name"))
                .setStartsAt(Clock.at(day, at).toString()).build());
          }
          return id;
        });
    return out;
  }

  /**
   * The time has to be inside a shift and free. The database has the last word
   * when two people book at once.
   */
  private void place(BookingRow b, String staffId, String startsAt) {
    var staff = store.need(StaffRow.class, staffId, "provider");
    var at = Problem.moment(startsAt, "time");
    var day = Clock.at(at).toLocalDate();
    var free = freeOn(day, null, staff.id, b.minutes, b.id);
    if (free.stream().noneMatch(s -> s.getStartsAt().equals(at.toString())))
      throw Problem.clash(TAKEN);
    b.staffId = staff.id;
    b.startsAt = at;
    b.day = day;
    b.clinicId = db.rows("SELECT clinic_id FROM shift WHERE staff_id = :staff AND day = :day",
        with("staff", staff.id, "day", day), (rs, n) -> rs.getObject(1, UUID.class)).getFirst();
  }

  private Appointment save(BookingRow b) {
    try {
      store.flush();
    } catch (DataIntegrityViolationException | jakarta.persistence.PersistenceException e) {
      if (String.valueOf(e.getMessage()).contains("one_at_a_time")
          || (e.getCause() != null && String.valueOf(e.getCause().getMessage()).contains("one_at_a_time")))
        throw Problem.clash(TAKEN);
      throw e;
    }
    return show(b.id);
  }

  private static String when(Appointment a) {
    var at = Clock.at(Instant.parse(a.getStartsAt()));
    return Text.day(at.toLocalDate()) + " at " + String.format("%d:%02d", at.getHour(), at.getMinute());
  }

  @Transactional
  public Appointment book(BookRequest q) {
    var service = Prices.SERVICES.stream().filter(s -> s.kind().equals(q.getKind())).findFirst()
        .orElseThrow(() -> Problem.wrong("Pick a kind of visit.", "kind"));
    var b = new BookingRow();
    b.patientId = Problem.id(q.getPatientId(), "patient");
    b.patientName = Problem.need(q.getPatientName(), 120, "a patient", "patient");
    b.patientPhone = q.getPatientPhone();
    b.kind = service.kind();
    b.minutes = q.getMinutes() == 0 ? service.minutes() : Math.clamp(q.getMinutes(), 10, 240);
    b.reason = Problem.most(q.getReason(), 200, "reason");
    b.source = SOURCES.contains(q.getSource()) ? q.getSource() : "PHONE";
    b.bookedOn = Clock.today();
    place(b, q.getStaffId(), q.getStartsAt());
    store.add(b);
    var a = save(b);
    if (!q.getWaitingId().isEmpty())
      db.run("DELETE FROM waiting WHERE id = :id", with("id", Problem.id(q.getWaitingId(), "waiting patient")));
    outbox.log("Booked " + a.getPatientName() + " with " + a.getStaffName() + ", " + when(a),
        "appointments?day=" + b.day);
    return a;
  }

  @Transactional
  public Appointment move(MoveRequest q) {
    var b = store.need(BookingRow.class, q.getId(), "appointment");
    Store.sameVersion(q.getVersion(), b.version, BookingRow.class, b.id);
    if (!b.status.equals("BOOKED"))
      throw Problem.clash("Only a visit that has not started can move.");
    place(b, q.getStaffId(), q.getStartsAt());
    var a = save(b);
    outbox.log("Moved " + a.getPatientName() + " to " + when(a) + " with " + a.getStaffName(),
        "appointments?day=" + b.day);
    return a;
  }

  private static final Map<String, Set<String>> STEPS = Map.of(
      "BOOKED", Set.of("ARRIVED", "NO_SHOW", "CANCELLED"),
      "ARRIVED", Set.of("IN_ROOM", "LEFT", "CANCELLED", "BOOKED"),
      "IN_ROOM", Set.of("DONE", "ARRIVED"),
      "NO_SHOW", Set.of("BOOKED", "ARRIVED"),
      "CANCELLED", Set.of("BOOKED"));
  private static final Map<String, String> SAID = Map.of("BOOKED", "Put back", "ARRIVED", "Checked in", "IN_ROOM",
      "Took to a room:", "DONE", "Finished the visit of", "NO_SHOW", "Marked as not come:", "CANCELLED",
      "Cancelled the visit of", "LEFT", "Marked as left early:");

  @Transactional
  public Appointment status(StatusChange q) {
    var b = store.need(BookingRow.class, q.getId(), "appointment");
    if (b.status.equals(q.getStatus()))
      return show(b.id);
    if (!STEPS.getOrDefault(b.status, Set.of()).contains(q.getStatus()))
      throw Problem.clash("This visit has moved on in the meantime. Load the page again.");
    step(b, q.getStatus(), Instant.now());
    if (q.getStatus().equals("CANCELLED"))
      b.note = Problem.most(q.getReason(), 200, "reason");
    var a = save(b);
    outbox.log(SAID.get(b.status) + " " + b.patientName, "appointments?day=" + b.day);
    return a;
  }

  /**
   * One step of the day, also for the sample practice where the day goes on by
   * itself.
   */
  void step(BookingRow b, String to, Instant at) {
    switch (to) {
      case "ARRIVED" -> {
        if (b.day.isAfter(Clock.today()))
          throw Problem.clash("This visit is on another day.");
        if (b.arrivedAt == null)
          b.arrivedAt = at;
        b.roomedAt = null;
        b.roomId = null;
      }
      case "IN_ROOM" -> {
        b.roomedAt = at;
        b.roomId = freeRoom(b);
      }
      case "DONE" -> {
        b.finishedAt = at;
        outbox.tell("care", "booking.done", show(b.id));
      }
      case "BOOKED" -> {
        b.arrivedAt = null;
        b.roomedAt = null;
        b.roomId = null;
      }
      default -> b.roomId = null;
    }
    b.status = to;
  }

  private UUID freeRoom(BookingRow b) {
    var kind = b.kind.equals("IMAGING") ? "IMAGING" : b.kind.equals("LAB") ? "LAB" : "EXAM";
    return db.rows(
        "SELECT r.id FROM room r WHERE r.clinic_id = :clinic AND NOT EXISTS (SELECT 1 FROM booking b WHERE b.room_id = r.id AND b.status = 'IN_ROOM') ORDER BY (r.kind = :kind) DESC, r.place LIMIT 1",
        with("clinic", b.clinicId, "kind", kind), (rs, n) -> rs.getObject(1, UUID.class)).stream().findFirst()
        .orElseThrow(() -> Problem.clash("Every room is taken. Finish a visit first."));
  }

  private static final String WAITING = "SELECT id, patient_id, patient_name, patient_phone, clinic_id, kind, wants, since, minutes FROM waiting";

  Waiting waiting(Find q) {
    return Waiting.newBuilder()
        .addAllRows(db.list(WaitingRow.getDefaultInstance(),
            WAITING + " WHERE CAST(:clinic AS uuid) IS NULL OR clinic_id = :clinic ORDER BY since, patient_name",
            with("clinic", idOrAll(q.getClinicId()))))
        .build();
  }

  @Transactional
  public WaitingRow addWaiting(WaitingRow q) {
    var w = new WaitingTableRow();
    w.patientId = Problem.id(q.getPatientId(), "patient");
    w.patientName = Problem.need(q.getPatientName(), 120, "a patient", "patient");
    w.patientPhone = q.getPatientPhone();
    w.clinicId = Problem.id(q.getClinicId(), "clinic");
    w.kind = Prices.forKind(q.getKind()).kind();
    w.minutes = Prices.forKind(w.kind).minutes();
    w.wants = Problem.most(q.getWants(), 200, "wants");
    w.since = Clock.today();
    store.add(w);
    store.flush();
    outbox.log("Put " + w.patientName + " on the waitlist", "appointments/waitlist");
    return db.one(WaitingRow.getDefaultInstance(), WAITING + " WHERE id = :id", with("id", w.id)).orElseThrow();
  }

  @Transactional
  public void dropWaiting(String id) {
    db.run("DELETE FROM waiting WHERE id = :id", with("id", Problem.id(id, "waiting patient")));
  }

  /**
   * Lays people from the waitlist into the free times of a thin day. Nothing is
   * booked until "apply" is set.
   */
  @Transactional
  public FillPlan fill(FillRequest q) {
    var day = Problem.day(q.getDay(), "day");
    var clinic = Problem.id(q.getClinicId(), "clinic");
    var chosen = new HashSet<>(q.getWaitingIdsList());
    var people = waiting(Find.newBuilder().setClinicId(q.getClinicId()).build()).getRowsList();
    var plan = FillPlan.newBuilder().setOpenSlots(freeOn(day, clinic, null, 30, null).size());
    var taken = new ArrayList<Busy>();
    for (var who : people) {
      if (!chosen.isEmpty() && !chosen.contains(who.getId()))
        continue;
      for (var slot : freeOn(day, clinic, null, who.getMinutes(), null)) {
        int at = Clock.minuteOf(Instant.parse(slot.getStartsAt()));
        var busy = new Busy(UUID.fromString(slot.getStaffId()), new Span(at, at + who.getMinutes()));
        if (taken.stream().anyMatch(t -> t.staff().equals(busy.staff()) && t.span().meets(busy.span())))
          continue;
        taken.add(busy);
        plan.addSteps(FillStep.newBuilder().setWho(who).setSlot(slot));
        break;
      }
    }
    if (q.getApply()) {
      for (var step : plan.getStepsList()) {
        book(BookRequest.newBuilder().setPatientId(step.getWho().getPatientId())
            .setPatientName(step.getWho().getPatientName()).setPatientPhone(step.getWho().getPatientPhone())
            .setStaffId(step.getSlot().getStaffId()).setStartsAt(step.getSlot().getStartsAt())
            .setKind(step.getWho().getKind()).setMinutes(step.getWho().getMinutes())
            .setReason("From the waitlist. Call to confirm.").setSource("PHONE").setWaitingId(step.getWho().getId())
            .build());
      }
      plan.setBooked(plan.getStepsCount());
    }
    return plan.build();
  }
}
