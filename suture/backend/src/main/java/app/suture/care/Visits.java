package app.suture.care;

import static app.suture.common.Db.with;

import app.suture.care.Tables.MedicineRow;
import app.suture.care.Tables.PatientRow;
import app.suture.care.Tables.VisitRow;
import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Outbox;
import app.suture.common.Peers;
import app.suture.common.Problem;
import app.suture.common.Store;
import app.suture.common.Taker;
import app.suture.core.Clock;
import app.suture.core.MedicineCheck;
import app.suture.core.MedicineCheck.Listed;
import app.suture.core.Prices;
import app.suture.proto.Allergy;
import app.suture.proto.Appointment;
import app.suture.proto.ClinicalWork;
import app.suture.proto.Event;
import app.suture.proto.Find;
import app.suture.proto.Id;
import app.suture.proto.Medicine;
import app.suture.proto.Message;
import app.suture.proto.Mismatch;
import app.suture.proto.Settle;
import app.suture.proto.Slice;
import app.suture.proto.StatusChange;
import app.suture.proto.TestResult;
import app.suture.proto.Visit;
import app.suture.proto.VisitFile;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Visit notes, from the first word to the signature. */
@Component
class Visits implements Taker {
  /** The place holder takes the texts of the note, or none of them. */
  static final String VISIT = "SELECT v.id, v.patient_id, p.name AS patient_name, v.staff_id, v.staff_name, v.clinic_id, v.at, v.kind, v.reason, v.status, %s, v.service_code, v.signed_by, v.signed_at, v.version FROM visit v JOIN patient p ON p.id = v.patient_id ";
  private static final String TEXTS = "v.story, v.findings, v.assessment, v.plan";

  private final Db db;
  private final Store store;
  private final Outbox outbox;
  private final Peers peers;
  private final Patients patients;

  Visits(Db db, Store store, Outbox outbox, Peers peers, Patients patients) {
    this.db = db;
    this.store = store;
    this.outbox = outbox;
    this.peers = peers;
    this.patients = patients;
  }

  Visit show(UUID id) {
    return db.one(Visit.getDefaultInstance(), VISIT.formatted(TEXTS) + "WHERE v.id = :id", with("id", id)).orElseThrow(() -> Problem.gone("visit"));
  }

  /** What waits for a clinician. With a staff id only the notes of that person. */
  ClinicalWork work(Find q) {
    var values = with("staff", q.getStaffId().isEmpty() ? null : Problem.id(q.getStaffId(), "person"), "clinic", q.getClinicId().isEmpty() ? null : Problem.id(q.getClinicId(), "clinic"), "today", Clock.today());
    var mine = " AND (CAST(:staff AS uuid) IS NULL OR v.staff_id = :staff) AND (CAST(:clinic AS uuid) IS NULL OR v.clinic_id = :clinic)";
    var here = " AND (CAST(:clinic AS uuid) IS NULL OR p.clinic_id = :clinic)";
    return ClinicalWork.newBuilder()
        .addAllOpen(db.list(Visit.getDefaultInstance(), VISIT.formatted(TEXTS) + "WHERE v.status = 'DRAFT'" + mine + " ORDER BY v.at LIMIT 60", values))
        .setOpenTotal((int) db.number("SELECT count(*) FROM visit v WHERE v.status = 'DRAFT'" + mine, values))
        .addAllResults(db.list(TestResult.getDefaultInstance(), Patients.RESULT + "WHERE t.seen_by = ''" + here + " ORDER BY coalesce(t.value < t.low OR t.value > t.high, false) DESC, t.taken_on LIMIT 40", values))
        .addAllRenewals(db.list(Medicine.getDefaultInstance(), Patients.MEDICINE + "WHERE m.state = 'ACTIVE' AND m.runs_out < CAST(:today AS date) + 7" + here + " ORDER BY m.runs_out LIMIT 40", values))
        .addAllMessages(db.list(Message.getDefaultInstance(), Patients.MESSAGE + "WHERE m.from_patient AND NOT m.seen" + here + " ORDER BY m.at LIMIT 40", values))
        .addAllNotes(db.list(Slice.getDefaultInstance(), "SELECT v.staff_name AS key, count(*) AS value, max(CAST(:today AS date) - CAST(v.at AS date)) AS other FROM visit v WHERE v.status = 'DRAFT'" + mine + " GROUP BY 1 ORDER BY 2 DESC", values))
        .setSignedWeek((int) db.number("SELECT count(*) FROM visit v WHERE v.signed_at > now() - interval '7 days'" + mine, values))
        .setOldestDays((int) db.number("SELECT coalesce(max(CAST(:today AS date) - CAST(v.at AS date)), 0) FROM visit v WHERE v.status = 'DRAFT'" + mine, values)).build();
  }

  VisitFile file(UUID id) {
    var v = show(id);
    var values = with("id", UUID.fromString(v.getPatientId()));
    var medicines = db.list(Medicine.getDefaultInstance(), Patients.MEDICINE + "WHERE m.patient_id = :id AND m.state = 'ACTIVE' ORDER BY m.name", values);
    var out = VisitFile.newBuilder().setVisit(v).setPatient(patients.show(UUID.fromString(v.getPatientId()))).addAllMedicines(medicines)
        .addAllAllergies(db.list(Allergy.getDefaultInstance(), Patients.ALLERGY, values))
        .addAllResults(db.list(TestResult.getDefaultInstance(), Patients.RESULT + "WHERE t.patient_id = :id ORDER BY t.taken_on DESC LIMIT 12", values));
    if (v.getStatus().equals("DRAFT")) out.addAllMismatches(mismatches(v, medicines)).addAllMissing(missing(v));
    return out.build();
  }

  private static List<Mismatch> mismatches(Visit v, List<Medicine> medicines) {
    var listed = medicines.stream().map(m -> new Listed(m.getId(), m.getName(), m.getDose())).toList();
    return MedicineCheck.compare(v.getStory() + "\n" + v.getAssessment() + "\n" + v.getPlan(), listed).stream()
        .map(d -> Mismatch.newBuilder().setMedicineId(d.id()).setName(d.name()).setListed(d.listed()).setWritten(d.written()).build()).toList();
  }

  private static List<String> missing(Visit v) {
    var out = new ArrayList<String>();
    if (v.getStory().isBlank()) out.add("What the patient said");
    if (v.getAssessment().isBlank()) out.add("Assessment");
    if (v.getPlan().isBlank()) out.add("Plan");
    return out;
  }

  /** Opens the note of a booking and takes the patient to a room, if that has not happened yet. */
  @Transactional
  public Visit start(String bookingId) {
    var id = Problem.id(bookingId, "appointment");
    if (store.find(VisitRow.class, id) != null) return show(id);
    var a = peers.schedule.getAppointment(Id.newBuilder().setId(bookingId).build());
    if (List.of("CANCELLED", "NO_SHOW", "LEFT").contains(a.getStatus())) throw Problem.clash("This patient was not seen, so there is no note to write.");
    if (a.getStatus().equals("BOOKED")) throw Problem.clash("Check the patient in first.");
    if (a.getStatus().equals("ARRIVED")) a = peers.schedule.setStatus(StatusChange.newBuilder().setId(a.getId()).setStatus("IN_ROOM").build());
    open(a);
    store.flush();
    return show(id);
  }

  private VisitRow open(Appointment a) {
    var v = new VisitRow();
    v.id = UUID.fromString(a.getId());
    v.patientId = store.need(PatientRow.class, a.getPatientId(), "patient").id;
    v.staffId = UUID.fromString(a.getStaffId());
    v.staffName = a.getStaffName();
    v.clinicId = UUID.fromString(a.getClinicId());
    v.at = Instant.parse(a.getStartsAt());
    v.kind = a.getKind();
    v.reason = a.getReason();
    v.serviceCode = Prices.SERVICES.stream().filter(s -> s.name().equals(a.getReason())).findFirst().orElse(Prices.forKind(a.getKind())).code();
    return store.add(v);
  }

  /** A visit that ended without a note still needs one. */
  @Override
  public void take(Event event) {
    if (!event.getTopic().equals("booking.done")) return;
    var a = body(event, Appointment.getDefaultInstance());
    if (store.find(VisitRow.class, UUID.fromString(a.getId())) == null && store.find(PatientRow.class, UUID.fromString(a.getPatientId())) != null) open(a);
  }

  private VisitRow draft(String id) {
    var v = store.need(VisitRow.class, id, "visit");
    if (!v.status.equals("DRAFT")) throw Problem.clash("This note is signed and can't change any more.");
    return v;
  }

  @Transactional
  public VisitFile save(Visit q) {
    var v = draft(q.getId());
    Store.sameVersion(q.getVersion(), v.version, VisitRow.class, v.id);
    v.story = Problem.most(q.getStory(), 6000, "story");
    v.findings = Problem.most(q.getFindings(), 6000, "findings");
    v.assessment = Problem.most(q.getAssessment(), 6000, "assessment");
    v.plan = Problem.most(q.getPlan(), 6000, "plan");
    if (Prices.SERVICES.stream().anyMatch(s -> s.code().equals(q.getServiceCode()))) v.serviceCode = q.getServiceCode();
    store.flush();
    return file(v.id);
  }

  /** The note and the medicine list say different things. The clinician says which one is right, and the other one follows. */
  @Transactional
  public VisitFile settle(Settle q) {
    var v = draft(q.getVisitId());
    var m = store.need(MedicineRow.class, q.getMedicineId(), "medicine");
    if (!m.patientId.equals(v.patientId)) throw Problem.gone("medicine");
    var d = MedicineCheck.compare(v.story + "\n" + v.assessment + "\n" + v.plan, List.of(new Listed(m.id.toString(), m.name, m.dose))).stream().findFirst().orElseThrow(() -> Problem.clash("The two already say the same."));
    if (q.getNoteIsRight()) {
      outbox.log("Changed " + m.name + " on the medicine list to the dose in the note", "patients/" + m.patientId);
      m.dose = d.written();
    } else {
      v.story = correct(v.story, m, d.written());
      v.assessment = correct(v.assessment, m, d.written());
      v.plan = correct(v.plan, m, d.written());
    }
    store.flush();
    return file(v.id);
  }

  private static String correct(String text, MedicineRow m, String written) {
    var amount = written.split(" ");
    var find = java.util.regex.Pattern.compile("(\\b" + java.util.regex.Pattern.quote(m.name) + "\\b[^.;\\n]{0,40}?)" + java.util.regex.Pattern.quote(amount[0]) + "\\s?" + java.util.regex.Pattern.quote(amount[1]) + "\\b", java.util.regex.Pattern.CASE_INSENSITIVE);
    return find.matcher(text).replaceAll(r -> java.util.regex.Matcher.quoteReplacement(r.group(1) + m.dose));
  }

  @Transactional
  public Visit sign(String id) {
    var v = draft(id);
    var file = file(v.id);
    if (file.getMissingCount() > 0) throw Problem.wrong("Still empty: " + String.join(", ", file.getMissingList()) + ".");
    if (file.getMismatchesCount() > 0) throw Problem.wrong(file.getMismatches(0).getName() + " has another dose in the note than on the medicine list. Say which one is right first.");
    seal(v, Caller.now().name());
    store.flush();
    outbox.log("Signed the note of " + file.getVisit().getPatientName(), "visits/" + v.id);
    return show(v.id);
  }

  /** A signed note can be billed, and its booking is over. */
  void seal(VisitRow v, String by) {
    v.status = "SIGNED";
    v.signedBy = by;
    v.signedAt = Instant.now();
    var p = store.find(PatientRow.class, v.patientId);
    var day = Clock.at(v.at).toLocalDate();
    if (p.lastVisit == null || p.lastVisit.isBefore(day)) p.lastVisit = day;
    store.flush();
    var file = show(v.id);
    // The other services learn that it is signed. What it says stays here.
    var short_ = file.toBuilder().clearStory().clearFindings().clearAssessment().clearPlan().build();
    outbox.tell("billing", "visit.signed", app.suture.proto.VisitFile.newBuilder().setVisit(short_).setPatient(patients.show(p.id)).build());
    outbox.tell("schedule", "visit.signed", short_);
  }
}
