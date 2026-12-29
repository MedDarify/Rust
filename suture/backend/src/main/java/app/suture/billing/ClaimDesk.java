package app.suture.billing;

import static app.suture.common.Db.with;

import app.suture.billing.Tables.BatchRow;
import app.suture.billing.Tables.ClaimRow;
import app.suture.billing.Tables.InvoiceRow;
import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Outbox;
import app.suture.common.Problem;
import app.suture.common.Store;
import app.suture.common.Taker;
import app.suture.core.Clock;
import app.suture.core.Prices;
import app.suture.core.Text;
import app.suture.proto.Appeals;
import app.suture.proto.Batch;
import app.suture.proto.Batches;
import app.suture.proto.Claim;
import app.suture.proto.ClaimEvent;
import app.suture.proto.ClaimFile;
import app.suture.proto.ClaimFix;
import app.suture.proto.Claims;
import app.suture.proto.Event;
import app.suture.proto.Find;
import app.suture.proto.Hit;
import app.suture.proto.Hits;
import app.suture.proto.Moved;
import app.suture.proto.Payer;
import app.suture.proto.Slice;
import app.suture.proto.VisitFile;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Claims on their way to the payer and back. */
@Component
class ClaimDesk implements Taker {
  static final String CLAIM = """
      SELECT c.id, c.claim_no, c.appointment_id, c.patient_id, c.patient_name, c.clinic_id, c.staff_name, c.payer, c.service_code, c.service, c.kind, c.service_day,
        c.cents, c.paid_cents, CASE WHEN c.batch_id IS NOT NULL AND c.status = 'DENIED' THEN 'LEAVING' ELSE c.status END AS status, c.denial,
        c.appeal_by, c.auth_no, c.has_note, c.member_no, c.sent_on, c.answered_on, c.reworked_on IS NOT NULL AS reworked, c.version
      FROM claim c
      """;
  private static final int PAGE = 25;
  /** Refused, still in time, and what was missing is in our own files. */
  private static final String CAN_APPEAL = "c.status = 'DENIED' AND c.batch_id IS NULL AND c.denial = 'AUTH' AND c.auth_no <> '' AND c.appeal_by >= :today";

  private final Db db;
  private final Store store;
  private final Outbox outbox;
  private final int undoMinutes;

  ClaimDesk(Db db, Store store, Outbox outbox, @Value("${suture.undo-minutes}") int undoMinutes) {
    this.db = db;
    this.store = store;
    this.outbox = outbox;
    this.undoMinutes = undoMinutes;
  }

  static UUID idOrAll(String id) {
    return id.isEmpty() ? null : Problem.id(id, "filter");
  }

  static Claim withText(Claim c) {
    return c.getDenial().isEmpty() ? c : c.toBuilder().setDenialText(Prices.DENIALS.getOrDefault(c.getDenial(), c.getDenial())).build();
  }

  Claim show(UUID id) {
    return db.one(Claim.getDefaultInstance(), CLAIM + "WHERE c.id = :id", with("id", id)).map(ClaimDesk::withText).orElseThrow(() -> Problem.gone("claim"));
  }

  Claims list(Find q) {
    var values = with("status", q.getStatus(), "clinic", idOrAll(q.getClinicId()), "payer", q.getPayer(), "denial", q.getKind(), "q", q.getQ().strip(), "like", Text.like(q.getQ()),
        "from", q.getFrom().isEmpty() ? null : Problem.day(q.getFrom(), "from"), "to", q.getTo().isEmpty() ? null : Problem.day(q.getTo(), "to"), "size", PAGE, "skip", Math.max(0, q.getPage()) * PAGE);
    var some = " WHERE (CAST(:clinic AS uuid) IS NULL OR c.clinic_id = :clinic) AND (:payer = '' OR c.payer = :payer) AND (:denial = '' OR c.denial = :denial) AND (:q = '' OR c.patient_name ILIKE :like OR c.claim_no ILIKE :like) AND (CAST(:from AS date) IS NULL OR c.service_day >= :from) AND (CAST(:to AS date) IS NULL OR c.service_day <= :to)";
    var where = some + " AND (:status = '' OR c.status = :status)";
    int total = (int) db.number("SELECT count(*) FROM claim c" + where, values);
    return Claims.newBuilder().setTotal(total).setPages(Math.ceilDiv(total, PAGE)).setCents(db.number("SELECT coalesce(sum(c.cents), 0) FROM claim c" + where, values))
        .addAllRows(db.list(Claim.getDefaultInstance(), CLAIM + where + (q.getStatus().equals("DENIED") ? " ORDER BY c.appeal_by, c.id" : " ORDER BY c.service_day DESC, c.claim_no DESC") + " LIMIT :size OFFSET :skip", values).stream().map(ClaimDesk::withText).toList())
        .addAllByStatus(db.list(Slice.getDefaultInstance(), "SELECT c.status AS key, count(*) AS value, sum(c.cents) AS other FROM claim c" + some + " GROUP BY 1", values)).build();
  }

  ClaimFile file(String id) {
    var c = show(Problem.id(id, "claim"));
    var values = with("id", UUID.fromString(c.getId()), "payer", c.getPayer(), "kind", c.getKind(), "today", Clock.today());
    return ClaimFile.newBuilder().setClaim(c)
        .addAllEvents(db.list(ClaimEvent.getDefaultInstance(), "SELECT at, text, actor, tone FROM claim_event WHERE claim_id = :id ORDER BY at, id", values))
        // What became of the claims like this one in the last half year.
        .addAllSimilar(db.list(Slice.getDefaultInstance(), "SELECT status AS key, count(*) AS value FROM claim c WHERE payer = :payer AND kind = :kind AND service_day > CAST(:today AS date) - 180 GROUP BY 1 ORDER BY 2 DESC", values)).build();
  }

  void note(UUID claim, String text, String tone) {
    db.run("INSERT INTO claim_event (claim_id, text, actor, tone) VALUES (:id, :text, :actor, :tone)", with("id", claim, "text", text, "actor", Caller.now().name(), "tone", tone));
  }

  /** A signed note becomes a claim that waits to be sent. */
  @Override
  public void take(Event event) {
    if (!event.getTopic().equals("visit.signed")) return;
    var file = body(event, VisitFile.getDefaultInstance());
    var v = file.getVisit();
    var known = store.first(ClaimRow.class, "appointmentId", UUID.fromString(v.getId()));
    if (known != null) {
      if (!known.hasNote) {
        known.hasNote = true;
        note(known.id, "The visit note is signed now", "good");
      }
      return;
    }
    var service = Prices.service(v.getServiceCode());
    var payer = Prices.payer(file.getPatient().getPayer());
    var c = new ClaimRow();
    c.claimNo = "CL-" + db.number("SELECT nextval('claim_no')", with());
    c.appointmentId = UUID.fromString(v.getId());
    c.patientId = UUID.fromString(v.getPatientId());
    c.patientName = v.getPatientName();
    c.clinicId = UUID.fromString(v.getClinicId());
    c.staffName = v.getStaffName();
    c.payer = payer.code();
    c.memberNo = file.getPatient().getMemberNo();
    c.serviceCode = service.code();
    c.service = service.name();
    c.kind = service.kind();
    c.serviceDay = Clock.at(Instant.parse(v.getAt())).toLocalDate();
    c.cents = Math.round(service.cents() * payer.share() / 100) * 100;
    c.hasNote = true;
    store.add(c);
    store.flush();
    note(c.id, "Written from the signed note", "plain");
  }

  @Transactional
  public Moved send(List<String> ids) {
    if (ids.isEmpty() || ids.size() > 500) throw Problem.wrong("Pick between 1 and 500 claims.");
    long cents = 0;
    for (var id : ids) {
      var c = store.need(ClaimRow.class, id, "claim");
      if (!c.status.equals("DRAFT")) throw Problem.clash(c.claimNo + " was sent already. Load the page again.");
      if (!c.hasNote) throw Problem.clash(c.claimNo + " has no signed visit note yet.");
      c.sentOn = Clock.today();
      c.status = "SENT";
      cents += c.cents;
      if (c.payer.equals("SELF")) invoice(c, c.cents, c.service);
      note(c.id, c.payer.equals("SELF") ? "Invoice written for the patient" : "Sent to " + Prices.payer(c.payer).name(), "plain");
    }
    outbox.log("Sent " + Text.plural(ids.size(), "claim") + " worth " + Text.usd(cents), "billing/claims?status=SENT");
    return Moved.newBuilder().setCount(ids.size()).setCents(cents).build();
  }

  private void invoice(ClaimRow c, long cents, String about) {
    var i = new InvoiceRow();
    i.invoiceNo = "IN-" + db.number("SELECT nextval('invoice_no')", with());
    i.claimId = c.id;
    i.patientId = c.patientId;
    i.patientName = c.patientName;
    i.clinicId = c.clinicId;
    i.about = about;
    i.cents = cents;
    i.issuedOn = Clock.today();
    i.dueOn = Clock.today().plusDays(30);
    store.add(i);
  }

  /** Puts a missing number on a refused claim and sends it again. */
  @Transactional
  public Claim fix(ClaimFix q) {
    var c = store.need(ClaimRow.class, q.getId(), "claim");
    Store.sameVersion(q.getVersion(), c.version, ClaimRow.class, c.id);
    if (c.status.equals("PAID") || c.status.equals("SENT") || c.status.equals("APPEALED") || c.batchId != null) throw Problem.clash("This claim is with the payer or paid, so it can't change.");
    c.authNo = Problem.most(q.getAuthNo(), 40, "authNo");
    c.memberNo = Problem.need(q.getMemberNo(), 40, "the member number", "memberNo");
    if (c.status.equals("DENIED")) {
      if (c.denial.equals("AUTH") && c.authNo.isEmpty()) throw Problem.wrong("Enter the approval number.", "authNo");
      if (!c.hasNote) throw Problem.clash("This claim needs a signed visit note first.");
      if (c.appealBy.isBefore(Clock.today())) throw Problem.clash("The last day for an appeal was " + Text.day(c.appealBy) + ".");
      c.status = "APPEALED";
      c.reworkedOn = Clock.today();
      note(c.id, "Corrected and sent again", "plain");
      outbox.log("Corrected " + c.claimNo + " and sent it again", "claims/" + c.id);
    } else {
      note(c.id, "Corrected the numbers", "plain");
    }
    store.flush();
    return show(c.id);
  }

  @Transactional
  public Claim writeOff(String id, String reason) {
    var c = store.need(ClaimRow.class, id, "claim");
    if (!c.status.equals("DENIED") || c.batchId != null) throw Problem.clash("Only a refused claim can be written off.");
    c.status = "LOST";
    note(c.id, "Written off: " + Problem.need(reason, 200, "a reason", "text"), "bad");
    outbox.log("Wrote off " + c.claimNo + ", " + Text.usd(c.cents), "claims/" + c.id);
    store.flush();
    return show(c.id);
  }

  Appeals appeals(Find q) {
    var values = with("clinic", idOrAll(q.getClinicId()), "payer", q.getPayer(), "today", Clock.today());
    var rows = db.list(Claim.getDefaultInstance(), CLAIM + "WHERE " + CAN_APPEAL + " AND (CAST(:clinic AS uuid) IS NULL OR c.clinic_id = :clinic) AND (:payer = '' OR c.payer = :payer) ORDER BY c.appeal_by, c.claim_no", values).stream().map(ClaimDesk::withText).toList();
    var ready = rows.stream().filter(Claim::getHasNote).toList();
    var held = rows.stream().filter(c -> !c.getHasNote()).toList();
    return Appeals.newBuilder().addAllReady(ready).addAllHeld(held).setReadyCents(ready.stream().mapToLong(Claim::getCents).sum()).setHeldCents(held.stream().mapToLong(Claim::getCents).sum())
        .setChance(db.decimal("SELECT coalesce(avg((recovered_on IS NOT NULL)::int), 0) FROM claim WHERE reworked_on IS NOT NULL AND status IN ('PAID', 'LOST')", values))
        .setLookedAt((int) db.number("SELECT count(*) FROM claim WHERE reworked_on IS NOT NULL AND status IN ('PAID', 'LOST')", values)).build();
  }

  private static final String BATCH = "SELECT id, claims, cents, status, leaves_at, approved_by, created_at, title FROM batch";

  private Batch batch(UUID id) {
    return db.one(Batch.getDefaultInstance(), BATCH + " WHERE id = :id", with("id", id)).orElseThrow(() -> Problem.gone("batch"));
  }

  /** The yes of a person. The letters still wait a few minutes, so a mistake can be taken back. */
  @Transactional
  public Batch approve(List<String> ids) {
    if (ids.isEmpty() || ids.size() > 500) throw Problem.wrong("Pick between 1 and 500 claims.");
    var b = new BatchRow();
    b.approvedBy = Caller.now().name();
    b.leavesAt = Instant.now().plusSeconds(undoMinutes * 60L);
    b.claims = ids.size();
    var rows = ids.stream().map(id -> store.need(ClaimRow.class, id, "claim")).toList();
    b.cents = rows.stream().mapToLong(c -> c.cents).sum();
    b.title = Text.plural(ids.size(), "appeal");
    store.add(b);
    store.flush();
    for (var c : rows) {
      if (!c.status.equals("DENIED") || c.batchId != null || c.appealBy.isBefore(Clock.today())) throw Problem.clash(c.claimNo + " can't be appealed any more. Load the page again.");
      if (!c.hasNote) throw Problem.clash(c.claimNo + " has no signed visit note, so it has to wait.");
      if (c.authNo.isEmpty()) throw Problem.clash(c.claimNo + " has no approval number.");
      c.batchId = b.id;
    }
    store.flush();
    outbox.log("Approved " + b.title + " worth " + Text.usd(b.cents), "billing/appeals");
    return batch(b.id);
  }

  @Transactional
  public Batch undo(String id) {
    db.rows("SELECT id FROM batch WHERE id = :id FOR UPDATE", with("id", Problem.id(id, "batch")), (rs, n) -> n);
    var b = store.need(BatchRow.class, id, "batch");
    if (!b.status.equals("WAITING")) throw Problem.clash("These appeals have left already.");
    b.status = "UNDONE";
    db.run("UPDATE claim SET batch_id = NULL, version = version + 1 WHERE batch_id = :id", with("id", b.id));
    store.flush();
    outbox.log("Took back " + b.title, "billing/appeals");
    return batch(b.id);
  }

  Batches batches() {
    return Batches.newBuilder().addAllRows(db.list(Batch.getDefaultInstance(), BATCH + " ORDER BY created_at DESC LIMIT 20", with())).build();
  }

  @Scheduled(fixedDelay = 5000, initialDelay = 5000)
  @Transactional
  public void leave() {
    for (var id : db.rows("SELECT id FROM batch WHERE status = 'WAITING' AND leaves_at <= now() FOR UPDATE SKIP LOCKED", with(), (rs, n) -> rs.getObject(1, UUID.class))) {
      var b = store.find(BatchRow.class, id);
      b.status = "SENT";
      var values = with("id", id, "today", Clock.today(), "by", b.approvedBy);
      db.run("INSERT INTO claim_event (claim_id, text, actor) SELECT id, 'Appeal sent with the approval number', :by FROM claim WHERE batch_id = :id", values);
      db.run("UPDATE claim SET status = 'APPEALED', reworked_on = :today, version = version + 1 WHERE batch_id = :id", values);
      outbox.log("Sent " + b.title, "billing/appeals");
    }
  }

  List<Payer> payers() {
    return db.list(Payer.getDefaultInstance(), "SELECT code, name, kind FROM payer ORDER BY place", with());
  }

  Hits search(Find q) {
    var values = with("like", Text.like(q.getQ()));
    return Hits.newBuilder().addAllHits(db.list(Hit.getDefaultInstance(), "SELECT 'claim' AS kind, id, claim_no AS title, patient_name AS note FROM claim WHERE claim_no ILIKE :like ORDER BY service_day DESC LIMIT 5", values))
        .addAllHits(db.list(Hit.getDefaultInstance(), "SELECT 'invoice' AS kind, id, invoice_no AS title, patient_name AS note FROM invoice WHERE invoice_no ILIKE :like ORDER BY issued_on DESC LIMIT 5", values)).build();
  }
}
