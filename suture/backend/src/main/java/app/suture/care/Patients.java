package app.suture.care;

import static app.suture.common.Db.with;

import app.suture.care.Tables.MedicineRow;
import app.suture.care.Tables.PatientRow;
import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Outbox;
import app.suture.common.Problem;
import app.suture.common.Store;
import app.suture.core.Clock;
import app.suture.core.MedicineCheck;
import app.suture.core.Prices;
import app.suture.core.Text;
import app.suture.proto.Allergy;
import app.suture.proto.Brief;
import app.suture.proto.Find;
import app.suture.proto.Hit;
import app.suture.proto.Hits;
import app.suture.proto.Medicine;
import app.suture.proto.Message;
import app.suture.proto.Patient;
import app.suture.proto.PatientCounts;
import app.suture.proto.PatientFile;
import app.suture.proto.Renewal;
import app.suture.proto.Slice;
import app.suture.proto.TestResult;
import app.suture.proto.Visit;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** The directory of patients and what is in the file of each. */
@Component
class Patients {
  private static final int PAGE = 25;
  /** NEW in the first two months, OVERDUE past the day of a follow-up, QUIET after a year without a visit. */
  private static final String STATE = "CASE WHEN p.follow_up < :today THEN 'OVERDUE' WHEN p.since > CAST(:today AS date) - 60 THEN 'NEW' WHEN p.last_visit IS NULL OR p.last_visit < CAST(:today AS date) - 365 THEN 'QUIET' ELSE 'ACTIVE' END";
  private static final String PATIENT = "SELECT p.id, p.record_no, p.name, p.born, p.sex, p.phone, p.email, p.payer, p.member_no, p.clinic_id, p.since, p.last_visit, p.follow_up, " + STATE + """
       AS state,
        (SELECT count(*) FROM allergy a WHERE a.patient_id = p.id) AS allergies,
        (SELECT count(*) FROM message m WHERE m.patient_id = p.id AND m.from_patient AND NOT m.seen) AS unread
      FROM patient p
      """;
  static final String MEDICINE = "SELECT m.id, m.patient_id, p.name AS patient_name, m.name, m.dose, m.how, m.runs_out, m.refills, m.state FROM medicine m JOIN patient p ON p.id = m.patient_id ";
  static final String RESULT = "SELECT t.id, t.patient_id, p.name AS patient_name, t.name, t.kind, t.value, t.unit, t.low, t.high, t.taken_on, t.reading, t.seen_by, coalesce(t.value < t.low OR t.value > t.high, false) AS flagged FROM test_result t JOIN patient p ON p.id = t.patient_id ";
  static final String MESSAGE = "SELECT m.id, m.patient_id, p.name AS patient_name, m.from_patient, m.body, m.at, m.author, m.seen FROM message m JOIN patient p ON p.id = m.patient_id ";
  static final String ALLERGY = "SELECT id, patient_id, name, reaction, year FROM allergy WHERE patient_id = :id ORDER BY name";

  private final Db db;
  private final Store store;
  private final Outbox outbox;

  Patients(Db db, Store store, Outbox outbox) {
    this.db = db;
    this.store = store;
    this.outbox = outbox;
  }

  private static UUID idOrAll(String id) {
    return id.isEmpty() ? null : Problem.id(id, "filter");
  }

  app.suture.proto.Patients list(Find q) {
    var values = with("today", Clock.today(), "q", q.getQ().strip(), "like", Text.like(q.getQ()), "clinic", idOrAll(q.getClinicId()), "payer", q.getPayer(), "state", q.getStatus(), "size", PAGE, "skip", Math.max(0, q.getPage()) * PAGE);
    var where = " WHERE (:q = '' OR p.name ILIKE :like OR p.record_no ILIKE :like OR p.phone LIKE :like) AND (CAST(:clinic AS uuid) IS NULL OR p.clinic_id = :clinic) AND (:payer = '' OR p.payer = :payer) AND (:state = '' OR " + STATE + " = :state)";
    int total = (int) db.number("SELECT count(*) FROM patient p" + where, values);
    var counts = counts();
    // How long the overdue ones have been waiting, in months.
    return app.suture.proto.Patients.newBuilder().addAllRows(db.list(Patient.getDefaultInstance(), PATIENT + where + (q.getStatus().equals("OVERDUE") ? " ORDER BY p.follow_up" : " ORDER BY p.last_visit DESC NULLS LAST") + ", p.id LIMIT :size OFFSET :skip", values))
        .setTotal(total).setPages(Math.ceilDiv(total, PAGE)).setActive(counts.getActive()).setOverdue(counts.getOverdue())
        .addAllWaiting(db.list(Slice.getDefaultInstance(), "SELECT least(11, (CAST(:today AS date) - follow_up) / 30) AS key, count(*) AS value FROM patient WHERE follow_up < :today AND (CAST(:clinic AS uuid) IS NULL OR clinic_id = :clinic) GROUP BY 1 ORDER BY 1", values)).build();
  }

  PatientCounts counts() {
    return db.one(PatientCounts.getDefaultInstance(), """
        SELECT count(*) AS total, count(*) FILTER (WHERE last_visit >= CAST(:today AS date) - 365) AS active, count(*) FILTER (WHERE follow_up < :today) AS overdue,
          count(*) FILTER (WHERE since > CAST(:today AS date) - 60) AS fresh FROM patient""", with("today", Clock.today())).orElseThrow();
  }

  Patient show(UUID id) {
    return db.one(Patient.getDefaultInstance(), PATIENT + "WHERE p.id = :id", with("id", id, "today", Clock.today())).orElseThrow(() -> Problem.gone("patient"));
  }

  PatientFile file(String text) {
    var id = Problem.id(text, "patient");
    Map<String, Object> values = with("id", id);
    boolean notes = app.suture.core.Access.can(Caller.now().role(), app.suture.core.Access.Area.CLINICAL, app.suture.core.Access.Level.VIEW);
    var file = PatientFile.newBuilder().setPatient(show(id))
        .addAllAllergies(db.list(Allergy.getDefaultInstance(), ALLERGY, values))
        .addAllMessages(db.list(Message.getDefaultInstance(), MESSAGE + "WHERE m.patient_id = :id ORDER BY m.at", values))
        .addAllVisits(db.list(Visit.getDefaultInstance(), Visits.VISIT.formatted(notes ? "v.story, v.findings, v.assessment, v.plan" : "''::text AS story") + "WHERE v.patient_id = :id ORDER BY v.at DESC LIMIT 60", values));
    // People without clinical rights see who came when, and none of what was said, found or prescribed.
    if (!notes) return file.build();
    file.addAllProblems(db.list(app.suture.proto.Problem.getDefaultInstance(), "SELECT id, patient_id, name, since, state FROM problem WHERE patient_id = :id ORDER BY state, since", values))
        .addAllMedicines(db.list(Medicine.getDefaultInstance(), MEDICINE + "WHERE m.patient_id = :id ORDER BY m.state, m.name", values))
        .addAllResults(db.list(TestResult.getDefaultInstance(), RESULT + "WHERE t.patient_id = :id ORDER BY t.taken_on DESC, t.name", values));
    return file.addAllBrief(brief(file)).build();
  }

  /** What stands out in the file, each with the place it was read. No advice, only facts. */
  private static List<Brief> brief(PatientFile.Builder f) {
    var out = new java.util.ArrayList<Brief>();
    f.getResultsList().stream().filter(r -> r.getSeenBy().isEmpty()).limit(2).forEach(r -> out.add(note(r.getName() + " from " + day(r.getTakenOn()) + " is back and nobody has looked at it yet." + (r.getFlagged() ? " It is outside the usual range." : ""), "Results, " + r.getName(), "warn")));
    f.getMedicinesList().stream().filter(m -> m.getState().equals("ACTIVE") && LocalDate.parse(m.getRunsOut()).isBefore(Clock.today().plusDays(10))).limit(2)
        .forEach(m -> out.add(note(m.getName() + (LocalDate.parse(m.getRunsOut()).isBefore(Clock.today()) ? " ran out on " : " runs out on ") + day(m.getRunsOut()) + (m.getRefills() == 0 ? ", with no refill left." : "."), "Medicines", "warn")));
    f.getResultsList().stream().filter(r -> r.getFlagged() && !r.getSeenBy().isEmpty()).limit(1)
        .forEach(r -> out.add(note(r.getName() + " was " + number(r.getValue()) + " " + r.getUnit() + " on " + day(r.getTakenOn()) + ". The usual range is " + number(r.getLow()) + " to " + number(r.getHigh()) + ".", "Results, " + r.getName(), "plain")));
    long unread = f.getMessagesList().stream().filter(m -> m.getFromPatient() && !m.getSeen()).count();
    if (unread > 0) out.add(note(Text.plural(unread, "message waits", "messages wait") + " for an answer.", "Messages", "plain"));
    f.getVisitsList().stream().filter(v -> v.getStatus().equals("SIGNED")).findFirst().ifPresent(v -> out.add(note("Last seen by " + v.getStaffName() + ": " + v.getAssessment(), "Note of " + day(v.getAt().substring(0, 10)), "plain")));
    return out;
  }

  private static Brief note(String text, String source, String tone) {
    return Brief.newBuilder().setText(text).setSource(source).setTone(tone).build();
  }

  private static String day(String iso) {
    return Text.day(LocalDate.parse(iso));
  }

  static String number(double n) {
    return n == Math.rint(n) ? String.valueOf((long) n) : String.valueOf(n);
  }

  @Transactional
  public Patient save(Patient q) {
    boolean fresh = q.getId().isEmpty();
    var p = fresh ? new PatientRow() : store.need(PatientRow.class, q.getId(), "patient");
    p.name = Problem.need(q.getName(), 120, "a name", "name");
    p.born = Problem.day(q.getBorn(), "born");
    if (p.born.isAfter(Clock.today()) || p.born.isBefore(Clock.today().minusYears(130))) throw Problem.wrong("Check the day of birth.", "born");
    if (!Set.of("Female", "Male", "Other").contains(q.getSex())) throw Problem.wrong("Pick one.", "sex");
    p.sex = q.getSex();
    p.phone = Problem.most(q.getPhone(), 40, "phone");
    p.email = Problem.most(q.getEmail(), 200, "email");
    if (Prices.PAYERS.stream().noneMatch(x -> x.code().equals(q.getPayer()))) throw Problem.wrong("Pick who pays.", "payer");
    p.payer = q.getPayer();
    p.memberNo = p.payer.equals("SELF") ? "" : Problem.need(q.getMemberNo(), 40, "the member number", "memberNo");
    p.clinicId = Problem.id(q.getClinicId(), "clinic");
    if (fresh) {
      p.recordNo = "AM-" + db.number("SELECT nextval('record_no')", with());
      p.since = Clock.today();
      store.add(p);
    }
    store.flush();
    outbox.log((fresh ? "Added the patient " : "Changed the details of ") + p.name, "patients/" + p.id);
    return show(p.id);
  }

  @Transactional
  public void addAllergy(Allergy q) {
    var p = store.need(PatientRow.class, q.getPatientId(), "patient");
    var year = q.getYear().strip();
    if (!year.isEmpty() && (!year.matches("\\d{4}") || Integer.parseInt(year) > Clock.today().getYear() || Integer.parseInt(year) < 1900)) throw Problem.wrong("Enter a year like 2019.", "year");
    db.run("INSERT INTO allergy (id, patient_id, name, reaction, year) VALUES (:id, :patient, :name, :reaction, :year)",
        with("id", UUID.randomUUID(), "patient", p.id, "name", Problem.need(q.getName(), 80, "what it is", "name"), "reaction", Problem.most(q.getReaction(), 120, "reaction"), "year", year));
    outbox.log("Added an allergy for " + p.name, "patients/" + p.id);
  }

  @Transactional
  public void addMedicine(Medicine q) {
    var p = store.need(PatientRow.class, q.getPatientId(), "patient");
    var m = new MedicineRow();
    m.patientId = p.id;
    m.name = Problem.need(q.getName(), 80, "the name of the medicine", "name");
    var allergy = db.list(Allergy.getDefaultInstance(), ALLERGY, with("id", p.id)).stream().filter(a -> MedicineCheck.sameName(m.name, a.getName())).findFirst();
    if (allergy.isPresent() && !q.getSure()) {
      var a = allergy.get();
      throw Problem.wrong("The patient is allergic to " + a.getName() + (a.getReaction().isEmpty() ? "." : ": " + a.getReaction().toLowerCase() + "."), "sure");
    }
    m.dose = Problem.need(q.getDose(), 40, "the dose", "dose");
    m.how = Problem.need(q.getHow(), 120, "how to take it", "how");
    m.runsOut = Problem.day(q.getRunsOut(), "runsOut");
    m.refills = Math.clamp(q.getRefills(), 0, 12);
    store.add(m);
    outbox.log(allergy.isPresent() ? "Added " + m.name + " for " + p.name + " despite an allergy" : "Added a medicine for " + p.name, "patients/" + p.id);
  }

  @Transactional
  public void renew(Renewal q) {
    var m = store.need(MedicineRow.class, q.getId(), "medicine");
    if (!m.state.equals("ACTIVE")) throw Problem.clash("This medicine was stopped.");
    int days = Math.clamp(q.getDays(), 7, 365);
    var from = m.runsOut.isBefore(Clock.today()) ? Clock.today() : m.runsOut;
    m.runsOut = from.plusDays(days);
    outbox.log("Renewed " + m.name + " for " + store.find(PatientRow.class, m.patientId).name, "patients/" + m.patientId);
  }

  @Transactional
  public void stop(String id) {
    var m = store.need(MedicineRow.class, id, "medicine");
    m.state = "STOPPED";
    outbox.log("Stopped " + m.name + " for " + store.find(PatientRow.class, m.patientId).name, "patients/" + m.patientId);
  }

  @Transactional
  public void seeResult(String id) {
    var values = with("id", Problem.id(id, "result"), "by", Caller.now().name());
    if (db.run("UPDATE test_result SET seen_by = :by WHERE id = :id AND seen_by = ''", values) == 0 && db.number("SELECT count(*) FROM test_result WHERE id = :id", values) == 0) throw Problem.gone("result");
  }

  @Transactional
  public void send(Message q) {
    var p = store.need(PatientRow.class, q.getPatientId(), "patient");
    db.run("UPDATE message SET seen = true WHERE patient_id = :id AND from_patient", with("id", p.id));
    db.run("INSERT INTO message (id, patient_id, from_patient, body, at, author, seen) VALUES (:id, :patient, false, :body, now(), :author, true)",
        with("id", UUID.randomUUID(), "patient", p.id, "body", Problem.need(q.getBody(), 2000, "a message", "body"), "author", Caller.now().name()));
    outbox.log("Wrote to " + p.name, "patients/" + p.id);
  }

  Hits search(Find q) {
    return Hits.newBuilder().addAllHits(db.list(Hit.getDefaultInstance(), "SELECT 'patient' AS kind, id, name AS title, record_no AS note FROM patient WHERE name ILIKE :like OR record_no ILIKE :like ORDER BY last_visit DESC NULLS LAST LIMIT 8", with("like", Text.like(q.getQ())))).build();
  }
}
