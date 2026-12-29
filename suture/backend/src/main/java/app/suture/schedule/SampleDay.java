package app.suture.schedule;

import static app.suture.common.Db.with;

import app.suture.common.Db;
import app.suture.common.Store;
import app.suture.core.Clock;
import app.suture.core.DayClock;
import app.suture.demo.Plan;
import app.suture.demo.Practice;
import app.suture.demo.Seed;
import app.suture.schedule.Tables.BookingRow;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** The calendar of the sample practice. With SIMULATE its days also go on by themselves. */
@Component
class SampleDay implements InitializingBean {
  private final Db db;
  private final Store store;
  private final Seed seed;
  private final Bookings bookings;
  private final TransactionTemplate tx;
  private final boolean simulate;

  SampleDay(Db db, Store store, Seed seed, Bookings bookings, TransactionTemplate tx, @Value("${suture.simulate}") boolean simulate) {
    this.db = db;
    this.store = store;
    this.seed = seed;
    this.bookings = bookings;
    this.tx = tx;
    this.simulate = simulate && seed.isDemo();
  }

  @Override
  public void afterPropertiesSet() {
    seed.withPlan(this::load);
  }

  private static UUID room(String clinic, int i) {
    return Practice.id("room:" + clinic + i);
  }

  private void load(Plan plan) {
    int place = 0;
    for (var c : Practice.CLINICS) {
      db.run("INSERT INTO clinic (id, slug, name, address, phone, opens, closes, place) VALUES (:id, :slug, :name, :address, :phone, :opens, :closes, :place)",
          with("id", c.id(), "slug", c.slug(), "name", c.name(), "address", c.address(), "phone", c.phone(), "opens", c.opens(), "closes", c.closes(), "place", place++));
      var names = new ArrayList<>(List.of("Room 1", "Room 2", "Room 3", "Room 4", "Room 5", "Lab"));
      if (c.imaging()) names.addAll(List.of("MRI", "CT and ultrasound"));
      if (c.slug().equals("fernhill")) names.removeAll(List.of("Room 4", "Room 5"));
      for (int i = 0; i < names.size(); i++) {
        var kind = names.get(i).startsWith("Room") ? "EXAM" : names.get(i).equals("Lab") ? "LAB" : "IMAGING";
        db.run("INSERT INTO room (id, clinic_id, name, kind, place) VALUES (:id, :clinic, :name, :kind, :place)", with("id", room(c.slug(), i), "clinic", c.id(), "name", names.get(i), "kind", kind, "place", i));
      }
    }
    int n = 0;
    for (var s : Practice.STAFF) {
      n++;
      db.run("INSERT INTO staff (id, name, role, title, clinic_id, email, phone, licence_no, licence_until, starts_on) VALUES (:id, :name, :role, :title, :clinic, :email, :phone, :no, :until, :starts)",
          with("id", s.id(), "name", s.name(), "role", s.role(), "title", s.title(), "clinic", s.clinicId(), "email", s.email(), "phone", "+1 555 02" + String.format("%02d", n),
              "no", s.licenceDays() == 0 ? "" : "LIC-" + (60_000 + n * 137), "until", s.licenceDays() == 0 ? null : plan.today.plusDays(s.licenceDays()), "starts", plan.today.minusDays(300 + n * 97L)));
    }
    shifts(plan);
    bookingRows(plan);
    timeOff(plan);
    waiting(plan);
    db.run("INSERT INTO closed_day (id, clinic_id, day, reason) SELECT gen_random_uuid(), id, :day, 'Fire safety check' FROM clinic WHERE slug = 'fernhill'", with("day", plan.today.plusDays(Plan.AHEAD + 3L)));
    db.run("ANALYZE", with());
  }

  private void shifts(Plan plan) {
    var rows = new ArrayList<Object[]>();
    // The week after next is planned, and nobody has told the staff yet.
    var open = Workforce.monday(plan.today.plusDays(14).toString());
    for (var day = plan.start; !day.isAfter(plan.today.plusDays(Plan.AHEAD)); day = day.plusDays(1)) {
      for (var s : Practice.STAFF) {
        var hours = Plan.shift(s, day);
        if (hours.length == 0) continue;
        boolean unfilled = !s.role().equals("PROVIDER") && !day.isBefore(open) && Math.floorMod(s.name().hashCode() + day.getDayOfYear(), 17) == 0;
        rows.add(new Object[] {UUID.randomUUID(), unfilled ? null : s.id(), s.clinicId(), Date.valueOf(day), hours[0], hours[1], s.role(), day.isBefore(open)});
      }
    }
    db.fill("INSERT INTO shift (id, staff_id, clinic_id, day, from_min, to_min, role, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", rows);
  }

  private void bookingRows(Plan plan) {
    var rows = new ArrayList<Object[]>();
    var busy = new HashSet<UUID>();
    for (var b : plan.bookings) {
      var start = Clock.at(b.day(), b.start());
      var in = Clock.at(b.day(), b.start() - 6);
      boolean came = !List.of("BOOKED", "CANCELLED", "NO_SHOW").contains(b.status());
      boolean seen = b.status().equals("DONE") || b.status().equals("IN_ROOM");
      var roomed = in.plusSeconds(b.waited() * 60L);
      if (b.status().equals("IN_ROOM") && roomed.isAfter(Instant.now())) roomed = Instant.now().minusSeconds(120);
      UUID room = null;
      for (int i = b.service().kind().equals("IMAGING") ? 6 : 0; b.status().equals("IN_ROOM") && room == null && i < 8; i++) if (busy.add(room(b.clinic().slug(), i))) room = room(b.clinic().slug(), i);
      rows.add(new Object[] {b.id(), b.patient().id(), b.patient().name(), b.patient().phone(), b.staff().id(), b.clinic().id(), Date.valueOf(b.day()), Timestamp.from(start), b.service().minutes(), b.service().kind(), b.service().name(),
          b.status(), b.source(), Date.valueOf(b.day().minusDays(b.daysAhead())), came ? Timestamp.from(in) : null, seen ? Timestamp.from(roomed) : null,
          b.status().equals("DONE") ? Timestamp.from(min(roomed.plusSeconds(b.service().minutes() * 60L), Instant.now())) : null, room, b.again()});
    }
    db.fill("INSERT INTO booking (id, patient_id, patient_name, patient_phone, staff_id, clinic_id, day, starts_at, minutes, kind, reason, status, source, booked_on, arrived_at, roomed_at, finished_at, room_id, again) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows);
  }

  private static Instant min(Instant a, Instant b) {
    return a.isBefore(b) ? a : b;
  }

  private void timeOff(Plan plan) {
    var asks = new HashMap<String, Object[]>();
    asks.put("Dana Pruitt", new Object[] {20, 24, "Family visit", "ASKED"});
    asks.put("Dr. Rafael Monteiro", new Object[] {31, 33, "Conference", "ASKED"});
    asks.put("Theo Marsh", new Object[] {9, 10, "Moving house", "ASKED"});
    asks.put("Olive Sandoval", new Object[] {5, 8, "Vacation", "YES"});
    asks.put("Kofi Mensah", new Object[] {-1, 1, "Sick leave", "YES"});
    asks.put("Victor Lam", new Object[] {-12, -9, "Vacation", "YES"});
    asks.forEach((name, a) -> db.run("INSERT INTO time_off (id, staff_id, from_day, to_day, reason, status, decided_by) VALUES (:id, :staff, :from, :to, :reason, :status, :by)",
        with("id", UUID.randomUUID(), "staff", Practice.id("staff:" + name), "from", plan.today.plusDays((int) a[0]), "to", plan.today.plusDays((int) a[1]), "reason", a[2], "status", a[3], "by", a[3].equals("YES") ? "Marcus Oyelaran" : "")));
  }

  private void waiting(Plan plan) {
    var wants = List.of("Any morning", "As soon as possible", "After work", "Any day this week", "Before the weekend");
    var kinds = List.of("FOLLOW_UP", "CHECKUP", "NEW_PATIENT", "FOLLOW_UP", "LAB");
    var minutes = List.of(20, 30, 40, 20, 20);
    int n = 0;
    for (var p : plan.patients) {
      boolean here = p.clinic().slug().equals("millbrook") ? Math.floorMod(p.no().hashCode(), 55) == 3 : Math.floorMod(p.no().hashCode(), 190) == 3;
      if (!here || ++n > 30) continue;
      db.run("INSERT INTO waiting (id, patient_id, patient_name, patient_phone, clinic_id, kind, wants, minutes, since) VALUES (:id, :patient, :name, :phone, :clinic, :kind, :wants, :minutes, :since)",
          with("id", UUID.randomUUID(), "patient", p.id(), "name", p.name(), "phone", p.phone(), "clinic", p.clinic().id(), "kind", kinds.get(n % 5), "wants", wants.get(n % 5), "minutes", minutes.get(n % 5), "since", plan.today.minusDays(2 + n % 19)));
    }
  }

  /** Moves the bookings of the sample practice along with the clock, one step a minute at most. */
  @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
  public void goOn() {
    if (!simulate) return;
    var today = Clock.today();
    int now = Clock.minuteOf(Instant.now());
    var ids = db.rows("SELECT id FROM booking WHERE day <= :today AND status IN ('BOOKED', 'ARRIVED', 'IN_ROOM') ORDER BY starts_at LIMIT 400", with("today", today), (rs, n) -> rs.getObject(1, UUID.class));
    for (var id : ids) {
      try {
        tx.executeWithoutResult(s -> advance(id, today, now));
      } catch (RuntimeException e) {
        // A room is taken or a person was faster. The next minute tries again.
        LoggerFactory.getLogger(SampleDay.class).debug("{} waits: {}", id, e.getMessage());
      }
    }
  }

  private void advance(UUID id, LocalDate today, int now) {
    var b = store.find(BookingRow.class, id);
    boolean past = b.day.isBefore(today);
    int late = Math.floorMod(id.hashCode(), 9) + 3;
    var next = past ? "DONE" : DayClock.status(Clock.minuteOf(b.startsAt), b.minutes, late, now);
    if (!DayClock.isAhead(b.status, next)) return;
    if (b.status.equals("BOOKED") && Math.floorMod(id.hashCode(), 17) == 0) {
      if (past || now > Clock.minuteOf(b.startsAt) + 20) bookings.step(b, "NO_SHOW", Instant.now());
      return;
    }
    var to = switch (b.status) {
      case "BOOKED" -> "ARRIVED";
      case "ARRIVED" -> "IN_ROOM";
      default -> "DONE";
    };
    var at = past ? b.startsAt.plusSeconds(60L * (to.equals("ARRIVED") ? -6 : to.equals("IN_ROOM") ? late : late + b.minutes)) : Instant.now();
    bookings.step(b, to, at);
  }

  /** Keeps six weeks of calendar in front of us: a day that is still empty is copied from four weeks before. */
  @Scheduled(fixedDelay = 3_600_000, initialDelay = 45_000)
  public void addDays() {
    if (!simulate) return;
    for (int i = 28; i <= Plan.AHEAD; i++) {
      var values = with("day", Clock.today().plusDays(i));
      tx.executeWithoutResult(s -> {
        if (db.number("SELECT count(*) FROM shift WHERE day = :day", values) > 0) return;
        db.run("INSERT INTO shift (id, staff_id, clinic_id, day, from_min, to_min, role) SELECT gen_random_uuid(), staff_id, clinic_id, :day, from_min, to_min, role FROM shift WHERE day = CAST(:day AS date) - 28", values);
        db.run("""
            INSERT INTO booking (id, patient_id, patient_name, patient_phone, staff_id, clinic_id, day, starts_at, minutes, kind, reason, source, booked_on)
            SELECT gen_random_uuid(), patient_id, patient_name, patient_phone, staff_id, clinic_id, :day, starts_at + interval '28 days', minutes, kind, reason, source, current_date
            FROM booking WHERE day = CAST(:day AS date) - 28 AND status <> 'CANCELLED' AND random() < 0.8""", values);
      });
    }
  }
}
