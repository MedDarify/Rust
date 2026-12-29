package app.suture.schedule;

import static app.suture.common.Db.with;

import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Outbox;
import app.suture.common.Problem;
import app.suture.common.Store;
import app.suture.core.Clock;
import app.suture.core.Text;
import app.suture.proto.ClosedDay;
import app.suture.proto.Decision;
import app.suture.proto.Find;
import app.suture.proto.Shift;
import app.suture.proto.Slice;
import app.suture.proto.StaffFile;
import app.suture.proto.StaffList;
import app.suture.proto.StaffMember;
import app.suture.proto.TimeOff;
import app.suture.proto.TimeOffList;
import app.suture.proto.Week;
import app.suture.schedule.Tables.ClinicRow;
import app.suture.schedule.Tables.ShiftRow;
import app.suture.schedule.Tables.StaffRow;
import app.suture.schedule.Tables.TimeOffRow;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Staff, their shifts and their days off. */
@Component
class Workforce {
  private static final Set<String> ROLES = Set.of("PROVIDER", "NURSE", "TECH", "DESK");
  private static final String MEMBER = """
      SELECT s.id, s.name, s.role, s.title, s.clinic_id, s.email, s.phone, s.licence_no, s.licence_until, s.starts_on, s.active,
        coalesce(b.visits, 0) AS visits, coalesce(b.on_time, 0) AS on_time,
        (SELECT coalesce(sum(h.to_min - h.from_min) / 60.0, 0) FROM shift h WHERE h.staff_id = s.id AND h.day BETWEEN CAST(:today AS date) - 29 AND :today) AS hours
      FROM staff s LEFT JOIN (
        SELECT staff_id, count(*) AS visits, avg((roomed_at <= starts_at + interval '15 minutes')::int) AS on_time FROM booking
        WHERE status = 'DONE' AND day BETWEEN CAST(:today AS date) - 29 AND :today GROUP BY 1) b ON b.staff_id = s.id
      """;
  /** "clash" says why a shift can't be worked as it stands. */
  private static final String SHIFT = """
      SELECT h.id, h.staff_id, s.name AS staff_name, h.clinic_id, h.day, h.from_min AS "from", h.to_min AS "to", h.role, h.published,
        CASE WHEN EXISTS (SELECT 1 FROM time_off t WHERE t.staff_id = h.staff_id AND t.status = 'YES' AND h.day BETWEEN t.from_day AND t.to_day) THEN 'Has this day off'
             WHEN EXISTS (SELECT 1 FROM closed_day x WHERE x.clinic_id = h.clinic_id AND x.day = h.day) THEN 'The clinic is closed'
             WHEN s.licence_until < h.day THEN 'The licence has run out by then' ELSE '' END AS clash
      FROM shift h LEFT JOIN staff s ON s.id = h.staff_id
      """;
  private static final String OFF = """
      SELECT t.id, t.staff_id, s.name AS staff_name, s.title, s.clinic_id, t.from_day AS "from", t.to_day AS "to", t.reason, t.status, t.decided_by,
        (SELECT count(*) FROM booking b WHERE b.staff_id = t.staff_id AND b.day BETWEEN t.from_day AND t.to_day AND b.status = 'BOOKED') AS booked
      FROM time_off t JOIN staff s ON s.id = t.staff_id
      """;

  private final Db db;
  private final Store store;
  private final Outbox outbox;

  Workforce(Db db, Store store, Outbox outbox) {
    this.db = db;
    this.store = store;
    this.outbox = outbox;
  }

  StaffList list(Find q) {
    var values = with("today", Clock.today(), "clinic", Bookings.idOrAll(q.getClinicId()), "role", q.getKind(), "q", q.getQ().strip(), "like", Text.like(q.getQ()));
    return StaffList.newBuilder().addAllRows(db.list(StaffMember.getDefaultInstance(), MEMBER + """
            WHERE (CAST(:clinic AS uuid) IS NULL OR s.clinic_id = :clinic) AND (:role = '' OR s.role = :role) AND (:q = '' OR s.name ILIKE :like OR s.title ILIKE :like)
            ORDER BY s.active DESC, array_position(ARRAY['PROVIDER', 'NURSE', 'TECH', 'DESK'], s.role), s.name""", values))
        .setLicencesSoon((int) db.number("SELECT count(*) FROM staff WHERE active AND licence_until < CAST(:today AS date) + 45", values))
        .setOffToday((int) db.number("SELECT count(*) FROM time_off WHERE status = 'YES' AND :today BETWEEN from_day AND to_day", values))
        .setOpenShifts((int) db.number("SELECT count(*) FROM shift WHERE staff_id IS NULL AND day >= :today", values)).build();
  }

  private StaffMember member(UUID id) {
    return db.one(StaffMember.getDefaultInstance(), MEMBER + "WHERE s.id = :id", with("today", Clock.today(), "id", id)).orElseThrow(() -> Problem.gone("person"));
  }

  StaffFile file(String id) {
    var values = with("id", Problem.id(id, "person"), "today", Clock.today());
    return StaffFile.newBuilder().setMember(member(Problem.id(id, "person")))
        .addAllShifts(db.list(Shift.getDefaultInstance(), SHIFT + "WHERE h.staff_id = :id AND h.day BETWEEN :today AND CAST(:today AS date) + 13 ORDER BY h.day", values))
        .addAllTimeOff(db.list(TimeOff.getDefaultInstance(), OFF + "WHERE t.staff_id = :id ORDER BY t.from_day DESC LIMIT 12", values))
        .addAllVisits(db.list(Slice.getDefaultInstance(), "SELECT to_char(date_trunc('week', day), 'YYYY-MM-DD') AS key, count(*) AS value FROM booking WHERE staff_id = :id AND status = 'DONE' AND day > CAST(:today AS date) - 84 GROUP BY 1 ORDER BY 1", values))
        .addAllKinds(db.list(Slice.getDefaultInstance(), "SELECT kind AS key, count(*) AS value FROM booking WHERE staff_id = :id AND status = 'DONE' AND day > CAST(:today AS date) - 84 GROUP BY 1 ORDER BY 2 DESC", values))
        .setWait(db.decimal("SELECT coalesce(avg(extract(epoch FROM roomed_at - arrived_at) / 60), 0) FROM booking WHERE staff_id = :id AND status = 'DONE' AND day > CAST(:today AS date) - 84", values))
        .setNoShow(db.decimal("SELECT coalesce(avg((status = 'NO_SHOW')::int), 0) FROM booking WHERE staff_id = :id AND status IN ('DONE', 'NO_SHOW') AND day > CAST(:today AS date) - 84", values)).build();
  }

  @Transactional
  public StaffMember save(StaffMember q) {
    boolean fresh = q.getId().isEmpty();
    var s = fresh ? new StaffRow() : store.need(StaffRow.class, q.getId(), "person");
    s.name = Problem.need(q.getName(), 80, "a name", "name");
    if (!ROLES.contains(q.getRole())) throw Problem.wrong("Pick a role.", "role");
    s.role = q.getRole();
    s.title = Problem.most(q.getTitle(), 80, "title");
    s.clinicId = store.need(ClinicRow.class, q.getClinicId(), "clinic").id;
    s.email = Problem.most(q.getEmail(), 200, "email");
    s.phone = Problem.most(q.getPhone(), 40, "phone");
    s.licenceNo = Problem.most(q.getLicenceNo(), 40, "licenceNo");
    s.licenceUntil = q.getLicenceUntil().isEmpty() ? null : Problem.day(q.getLicenceUntil(), "licenceUntil");
    if (fresh) {
      s.startsOn = Clock.today();
      store.add(s);
    } else {
      s.active = q.getActive();
      long ahead = s.active ? 0 : db.number("SELECT count(*) FROM booking WHERE staff_id = :id AND status = 'BOOKED' AND day >= :today", with("id", s.id, "today", Clock.today()));
      if (ahead > 0) throw Problem.wrong(Text.plural(ahead, "visit is", "visits are") + " still booked with this person. Move them first.", "active");
    }
    store.flush();
    outbox.log((fresh ? "Added " : "Changed ") + s.name, "workforce/" + s.id);
    return member(s.id);
  }

  static LocalDate monday(String day) {
    var d = day.isEmpty() ? Clock.today() : Problem.day(day, "from");
    return d.minusDays(d.getDayOfWeek().getValue() - 1L);
  }

  Week week(Find q) {
    var from = monday(q.getFrom());
    var values = with("from", from, "to", from.plusDays(6), "clinic", Bookings.idOrAll(q.getClinicId()), "today", Clock.today());
    return Week.newBuilder()
        .addAllShifts(db.list(Shift.getDefaultInstance(), SHIFT + "WHERE h.day BETWEEN :from AND :to AND (CAST(:clinic AS uuid) IS NULL OR h.clinic_id = :clinic) ORDER BY h.day, h.from_min", values))
        .addAllStaff(db.list(StaffMember.getDefaultInstance(), MEMBER + "WHERE s.active AND (CAST(:clinic AS uuid) IS NULL OR s.clinic_id = :clinic) ORDER BY array_position(ARRAY['PROVIDER', 'NURSE', 'TECH', 'DESK'], s.role), s.name", values))
        .addAllOff(db.list(TimeOff.getDefaultInstance(), OFF + "WHERE t.status = 'YES' AND t.from_day <= :to AND t.to_day >= :from", values))
        .addAllClosed(db.list(ClosedDay.getDefaultInstance(), "SELECT id, clinic_id, day, reason FROM closed_day WHERE day BETWEEN :from AND :to AND (CAST(:clinic AS uuid) IS NULL OR clinic_id = :clinic)", values))
        .setChanges((int) db.number("SELECT count(*) FROM shift WHERE NOT published AND day BETWEEN :from AND :to AND (CAST(:clinic AS uuid) IS NULL OR clinic_id = :clinic)", values)).build();
  }

  private Shift shift(UUID id) {
    return db.one(Shift.getDefaultInstance(), SHIFT + "WHERE h.id = :id", with("id", id)).orElseThrow(() -> Problem.gone("shift"));
  }

  @Transactional
  public Shift saveShift(Shift q) {
    boolean fresh = q.getId().isEmpty();
    var h = fresh ? new ShiftRow() : store.need(ShiftRow.class, q.getId(), "shift");
    var day = Problem.day(q.getDay(), "day");
    if (day.isBefore(Clock.today())) throw Problem.wrong("This day is over.", "day");
    if (q.getTo() - q.getFrom() < 60 || q.getFrom() < 0 || q.getTo() > 24 * 60) throw Problem.wrong("A shift takes at least an hour.", "to");
    var staff = q.getStaffId().isEmpty() ? null : store.need(StaffRow.class, q.getStaffId(), "person");
    if (!ROLES.contains(q.getRole()) && staff == null) throw Problem.wrong("Pick a role.", "role");
    if (!fresh) keepsVisits(h, staff, day, q.getFrom(), q.getTo());
    h.staffId = staff == null ? null : staff.id;
    h.role = staff == null ? q.getRole() : staff.role;
    h.clinicId = store.need(ClinicRow.class, q.getClinicId(), "clinic").id;
    h.day = day;
    h.fromMin = q.getFrom();
    h.toMin = q.getTo();
    h.published = false;
    if (staff != null && db.number("SELECT count(*) FROM shift WHERE staff_id = :staff AND day = :day AND id <> :id", with("staff", staff.id, "day", day, "id", h.id)) > 0) {
      throw Problem.wrong(staff.name + " already works on this day.", "staffId");
    }
    if (fresh) store.add(h);
    store.flush();
    return shift(h.id);
  }

  /** A booked visit never loses its provider because a shift changed. */
  private void keepsVisits(ShiftRow h, StaffRow staff, LocalDate day, int from, int to) {
    if (h.staffId == null) return;
    boolean same = staff != null && staff.id.equals(h.staffId) && day.equals(h.day);
    long hurt = db.rows("SELECT starts_at, minutes FROM booking WHERE staff_id = :staff AND day = :day AND status IN ('BOOKED', 'ARRIVED')", with("staff", h.staffId, "day", h.day), (rs, n) -> {
      int at = Clock.minuteOf(rs.getTimestamp(1).toInstant());
      return !same || at < from || at + rs.getInt(2) > to;
    }).stream().filter(x -> x).count();
    if (hurt > 0) throw Problem.clash(Text.plural(hurt, "booked visit does", "booked visits do") + " not fit into this change. Move them first.");
  }

  @Transactional
  public void dropShift(String id) {
    var h = store.need(ShiftRow.class, id, "shift");
    keepsVisits(h, null, h.day, 0, 0);
    store.drop(h);
  }

  @Transactional
  public int publish(Find q) {
    var from = monday(q.getFrom());
    var values = with("from", from, "to", from.plusDays(6), "clinic", Bookings.idOrAll(q.getClinicId()));
    int n = db.run("UPDATE shift SET published = true WHERE NOT published AND staff_id IS NOT NULL AND day BETWEEN :from AND :to AND (CAST(:clinic AS uuid) IS NULL OR clinic_id = :clinic)", values);
    if (n > 0) outbox.log("Published " + Text.plural(n, "shift") + " for the week of " + Text.day(from), "workforce/shifts");
    return n;
  }

  TimeOffList timeOff(Find q) {
    return TimeOffList.newBuilder().addAllRows(db.list(TimeOff.getDefaultInstance(), OFF + "WHERE (CAST(:clinic AS uuid) IS NULL OR s.clinic_id = :clinic) AND t.to_day >= CAST(:today AS date) - 30 ORDER BY (t.status = 'ASKED') DESC, t.from_day",
        with("clinic", Bookings.idOrAll(q.getClinicId()), "today", Clock.today()))).build();
  }

  @Transactional
  public TimeOff ask(TimeOff q) {
    var t = new TimeOffRow();
    var staff = store.need(StaffRow.class, q.getStaffId(), "person");
    t.staffId = staff.id;
    t.fromDay = Problem.day(q.getFrom(), "from");
    t.toDay = Problem.day(q.getTo(), "to");
    if (t.toDay.isBefore(t.fromDay)) throw Problem.wrong("The last day has to come after the first.", "to");
    if (t.fromDay.isBefore(Clock.today())) throw Problem.wrong("Pick days that are still to come.", "from");
    t.reason = Problem.need(q.getReason(), 160, "a reason", "reason");
    store.add(t);
    store.flush();
    outbox.log("Asked for time off for " + staff.name, "workforce/time-off");
    return db.one(TimeOff.getDefaultInstance(), OFF + "WHERE t.id = :id", with("id", t.id)).orElseThrow();
  }

  @Transactional
  public void decide(Decision q) {
    var t = store.need(TimeOffRow.class, q.getId(), "request");
    if (!t.status.equals("ASKED")) throw Problem.clash("Someone already decided about this.");
    var staff = store.find(StaffRow.class, t.staffId);
    if (q.getYes()) {
      long booked = db.number("SELECT count(*) FROM booking WHERE staff_id = :staff AND day BETWEEN :from AND :to AND status = 'BOOKED'", with("staff", t.staffId, "from", t.fromDay, "to", t.toDay));
      if (booked > 0) throw Problem.clash(Text.plural(booked, "visit is", "visits are") + " booked with " + staff.name + " on these days. Move them first.");
    }
    t.status = q.getYes() ? "YES" : "NO";
    t.decidedBy = Caller.now().name();
    outbox.log((q.getYes() ? "Approved" : "Refused") + " the time off of " + staff.name, "workforce/time-off");
  }
}
