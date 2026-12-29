package app.suture.billing;

import static app.suture.common.Db.with;

import app.suture.billing.Tables.ClaimRow;
import app.suture.billing.Tables.DepositRow;
import app.suture.billing.Tables.InvoiceRow;
import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Outbox;
import app.suture.common.Problem;
import app.suture.common.Store;
import app.suture.core.Clock;
import app.suture.core.Text;
import app.suture.proto.Aging;
import app.suture.proto.Cell;
import app.suture.proto.Claim;
import app.suture.proto.CohortCell;
import app.suture.proto.Comparison;
import app.suture.proto.DenialFlow;
import app.suture.proto.Deposit;
import app.suture.proto.DepositFile;
import app.suture.proto.Deposits;
import app.suture.proto.Find;
import app.suture.proto.Invoice;
import app.suture.proto.Invoices;
import app.suture.proto.MoneyMonth;
import app.suture.proto.PatientMoney;
import app.suture.proto.PaymentRequest;
import app.suture.proto.Reason;
import app.suture.proto.Revenue;
import app.suture.proto.RevenueMonth;
import app.suture.proto.Slice;
import app.suture.proto.Step;
import app.suture.proto.Why;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** What came in, what did not, and why. */
@Component
class Money {
  private static final int PAGE = 25;
  private static final String HERE = " AND (CAST(:clinic AS uuid) IS NULL OR c.clinic_id = :clinic)";
  private static final String INVOICE = "SELECT i.id, i.invoice_no, i.patient_id, i.patient_name, i.clinic_id, i.cents, i.paid_cents, i.issued_on, i.due_on, " + state() + " AS status, i.about FROM invoice i ";
  private static final String DEPOSIT = "SELECT d.id, d.reference, d.payer, d.day, d.cents, d.expected, d.status, d.note, (SELECT count(*) FROM claim c WHERE c.deposit_id = d.id) AS claims FROM deposit d ";

  private final Db db;
  private final Store store;
  private final Outbox outbox;
  private final ClaimDesk claims;

  Money(Db db, Store store, Outbox outbox, ClaimDesk claims) {
    this.db = db;
    this.store = store;
    this.outbox = outbox;
    this.claims = claims;
  }

  private static String state() {
    return "CASE WHEN i.paid_cents >= i.cents THEN 'PAID' WHEN i.due_on < CAST(:today AS date) THEN 'OVERDUE' WHEN i.paid_cents > 0 THEN 'PARTIAL' ELSE 'OPEN' END";
  }

  static YearMonth monthOf(String text) {
    if (text.length() < 7) return Clock.lastMonth();
    return YearMonth.from(Problem.day(text.substring(0, 7) + "-01", "month"));
  }

  private static Map<String, Object> month(YearMonth m, String clinic) {
    return with("from", m.atDay(1), "to", m.atEndOfMonth(), "clinic", ClaimDesk.idOrAll(clinic), "today", Clock.today());
  }

  MoneyMonth overview(Find q) {
    var m = monthOf(q.getFrom());
    var values = month(m, q.getClinicId());
    var in = " FROM claim c WHERE c.service_day BETWEEN :from AND :to" + HERE;
    var out = MoneyMonth.newBuilder().addAllPayers(claims.payers())
        .addAllCells(db.list(Cell.getDefaultInstance(), """
            SELECT c.clinic_id, c.payer, sum(c.cents) AS allowed, sum(c.paid_cents) AS paid, count(*) AS claims, count(*) FILTER (WHERE c.denial <> '') AS denials,
              coalesce(sum(c.cents - c.paid_cents) FILTER (WHERE c.status IN ('DENIED', 'LOST')), 0) AS denied, coalesce(sum(c.cents - c.paid_cents) FILTER (WHERE c.status IN ('SENT', 'APPEALED')), 0) AS waiting,
              coalesce(sum(c.cents) FILTER (WHERE c.status = 'DRAFT'), 0) AS draft""" + in + " GROUP BY 1, 2", values))
        .addAllWhy(db.list(Why.getDefaultInstance(), """
            SELECT c.clinic_id, c.payer, c.denial, count(*) AS claims, sum(c.cents) AS cents,
              count(*) FILTER (WHERE c.status = 'DENIED' AND c.batch_id IS NULL AND c.denial = 'AUTH' AND c.auth_no <> '' AND c.appeal_by >= :today) AS can_appeal,
              coalesce(sum(c.cents) FILTER (WHERE c.status = 'DENIED' AND c.batch_id IS NULL AND c.denial = 'AUTH' AND c.auth_no <> '' AND c.appeal_by >= :today), 0) AS appeal_cents""" + in + " AND c.status IN ('DENIED', 'LOST') GROUP BY 1, 2, 3 ORDER BY 5 DESC", values))
        .setFlow(db.one(DenialFlow.getDefaultInstance(), """
            SELECT count(*) AS claims, count(*) FILTER (WHERE denial <> '') AS denied, count(*) FILTER (WHERE reworked_on IS NOT NULL) AS reworked, count(*) FILTER (WHERE recovered_on IS NOT NULL) AS recovered,
              count(*) FILTER (WHERE status = 'DENIED') AS untouched, count(*) FILTER (WHERE status = 'APPEALED') AS waiting, count(*) FILTER (WHERE status = 'LOST') AS written_off,
              coalesce(sum(paid_cents) FILTER (WHERE recovered_on IS NOT NULL), 0) AS recovered_cents, coalesce(avg(recovered_on - reworked_on), 0) AS days,
              coalesce(max(CAST(:today AS date) - answered_on) FILTER (WHERE status = 'DENIED'), 0) AS oldest_days""" + in, values).orElseThrow())
        .setOpenDenials((int) db.number("SELECT count(*) FROM claim c WHERE c.status = 'DENIED' AND c.batch_id IS NULL AND c.appeal_by >= :today" + HERE, values))
        .setDrafts((int) db.number("SELECT count(*) FROM claim c WHERE c.status = 'DRAFT' AND c.service_day < CAST(:today AS date) - 5" + HERE, values))
        .setDraftCents(db.number("SELECT coalesce(sum(c.cents), 0) FROM claim c WHERE c.status = 'DRAFT' AND c.service_day < CAST(:today AS date) - 5" + HERE, values));
    var before = month(m.minusMonths(1), q.getClinicId());
    return out.setAllowedBefore(db.number("SELECT coalesce(sum(c.cents), 0)" + in, before)).setPaidBefore(db.number("SELECT coalesce(sum(c.paid_cents), 0)" + in, before))
        .setDeniedBefore((int) db.number("SELECT count(*)" + in + " AND c.denial <> ''", before)).setClaimsBefore((int) db.number("SELECT count(*)" + in, before)).build();
  }

  Revenue revenue(Find q) {
    var last = monthOf(q.getFrom());
    var values = with("from", last.minusMonths(11).atDay(1), "to", last.atEndOfMonth(), "clinic", ClaimDesk.idOrAll(q.getClinicId()), "today", Clock.today(), "cohort", last.minusMonths(7).atDay(1));
    return Revenue.newBuilder().addAllPayers(claims.payers())
        .addAllMonths(db.list(RevenueMonth.getDefaultInstance(), "SELECT to_char(c.service_day, 'YYYY-MM') AS month, c.payer, sum(c.paid_cents) AS paid, sum(c.cents) AS allowed FROM claim c WHERE c.service_day BETWEEN :from AND :to" + HERE + " GROUP BY 1, 2 ORDER BY 1", values))
        .addAllAging(db.list(Aging.getDefaultInstance(), """
            SELECT c.payer, coalesce(sum(c.cents - c.paid_cents) FILTER (WHERE c.status IN ('SENT', 'APPEALED') AND c.sent_on > CAST(:today AS date) - 15), 0) AS fresh,
              coalesce(sum(c.cents - c.paid_cents) FILTER (WHERE c.status IN ('SENT', 'APPEALED') AND c.sent_on BETWEEN CAST(:today AS date) - 30 AND CAST(:today AS date) - 15), 0) AS month,
              coalesce(sum(c.cents - c.paid_cents) FILTER (WHERE c.status IN ('SENT', 'APPEALED') AND c.sent_on < CAST(:today AS date) - 30), 0) AS older,
              coalesce(avg(c.paid_on - c.sent_on) FILTER (WHERE c.paid_on > CAST(:today AS date) - 120), 0) AS days
            FROM claim c WHERE true""" + HERE + " GROUP BY 1", values))
        // How much of a month's work was paid so many weeks after the visit.
        .addAllCohort(db.list(CohortCell.getDefaultInstance(), """
            SELECT to_char(c.service_day, 'YYYY-MM') AS month, w AS after, coalesce(sum(c.paid_cents) FILTER (WHERE c.paid_on <= c.service_day + w * 7), 0)::float8 / sum(c.cents) AS share
            FROM claim c CROSS JOIN unnest(ARRAY[1, 2, 3, 4, 6, 8, 12]) w
            WHERE c.service_day BETWEEN :cohort AND :to AND (date_trunc('month', c.service_day) + interval '1 month - 1 day')::date + w * 7 <= CAST(:today AS date)""" + HERE + " GROUP BY 1, 2 ORDER BY 1, 2", values)).build();
  }

  /** What moved the money between two months, one cause after the other. The steps add up exactly. */
  Comparison compare(Find q) {
    var m = monthOf(q.getFrom());
    var now = totals(m, q.getClinicId());
    var before = totals(m.minusMonths(1), q.getClinicId());
    // Taken in turn: more or fewer visits at the old price, then the price, then what was refused, then what is still on its way.
    double priceBefore = before.claims == 0 ? 0 : (double) before.allowed / before.claims;
    long visits = Math.round((now.claims - before.claims) * priceBefore);
    long mix = now.allowed - before.allowed - visits;
    long refused = -(now.denied - before.denied);
    long open = (now.paid - before.paid) - visits - mix - refused;
    var name = DateTimeFormatter.ofPattern("MMMM", Locale.US);
    var out = Comparison.newBuilder().setNow(now.paid).setBefore(before.paid).setNowLabel(m.format(name)).setBeforeLabel(m.minusMonths(1).format(name)).setClaimsLooked(now.claims + before.claims)
        .addSteps(step(m.minusMonths(1).format(name), before.paid, "TOTAL")).addSteps(step(visits >= 0 ? "More visits" : "Fewer visits", visits, "")).addSteps(step("Other services", mix, ""))
        .addSteps(step(refused < 0 ? "New denials" : "Fewer denials", refused, "")).addSteps(step("Still on its way", open, "")).addSteps(step(m.format(name), now.paid, "TOTAL"));
    var values = month(m, q.getClinicId());
    values.put("from2", m.minusMonths(1).atDay(1));
    out.addAllDenials(db.list(Slice.getDefaultInstance(), "SELECT to_char(date_trunc('week', c.service_day), 'YYYY-MM-DD') AS key, count(*) AS value FROM claim c WHERE c.denial <> '' AND c.service_day BETWEEN :from2 AND :to" + HERE + " GROUP BY 1 ORDER BY 1", values));
    // The payer and reason that grew most.
    db.rows("""
        SELECT c.payer, c.denial, count(*) FILTER (WHERE c.service_day >= :from) - count(*) FILTER (WHERE c.service_day < :from) AS more, count(*) FILTER (WHERE c.service_day >= :from) AS n,
          coalesce(sum(c.cents) FILTER (WHERE c.service_day >= :from), 0) AS cents
        FROM claim c WHERE c.denial <> '' AND c.service_day BETWEEN :from2 AND :to""" + HERE + " GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 1", values, (rs, n) -> {
      if (rs.getInt("more") > 2) out.setCausePayer(rs.getString("payer")).setCause(rs.getString("denial")).setCauseClaims(rs.getInt("n")).setCauseCents(rs.getLong("cents"));
      return n;
    });
    if (!out.getCause().isEmpty()) {
      values.put("payer", out.getCausePayer());
      values.put("denial", out.getCause());
      out.addAllKinds(db.list(Slice.getDefaultInstance(), "SELECT c.kind AS key, count(*) AS value FROM claim c WHERE c.payer = :payer AND c.denial = :denial AND c.service_day BETWEEN :from AND :to" + HERE + " GROUP BY 1 ORDER BY 2 DESC", values));
      out.setSince(m.atDay(1).toString());
    }
    return out.build();
  }

  private static Step step(String label, long cents, String kind) {
    return Step.newBuilder().setLabel(label).setCents(cents).setKind(kind).build();
  }

  private record Totals(int claims, long allowed, long paid, long denied) {}

  private Totals totals(YearMonth m, String clinic) {
    return db.rows("SELECT count(*), coalesce(sum(c.cents), 0), coalesce(sum(c.paid_cents), 0), coalesce(sum(c.cents - c.paid_cents) FILTER (WHERE c.status IN ('DENIED', 'LOST')), 0) FROM claim c WHERE c.service_day BETWEEN :from AND :to" + HERE,
        month(m, clinic), (rs, n) -> new Totals(rs.getInt(1), rs.getLong(2), rs.getLong(3), rs.getLong(4))).getFirst();
  }

  Deposits deposits(Find q) {
    var values = with("payer", q.getPayer(), "status", q.getStatus(), "from", Clock.today().minusDays(90));
    var where = "WHERE d.day >= :from AND (:payer = '' OR d.payer = :payer)";
    return Deposits.newBuilder().addAllRows(db.list(Deposit.getDefaultInstance(), DEPOSIT + where + " AND (:status = '' OR d.status = :status) ORDER BY (d.status = 'OFF') DESC, d.day DESC, d.payer", values))
        .setCents(db.number("SELECT coalesce(sum(d.cents), 0) FROM deposit d " + where, values)).setOpen((int) db.number("SELECT count(*) FROM deposit d " + where + " AND d.status = 'OFF'", values))
        .setOpenCents(db.number("SELECT coalesce(sum(abs(d.expected - d.cents)), 0) FROM deposit d " + where + " AND d.status = 'OFF'", values)).build();
  }

  DepositFile deposit(String text) {
    var id = Problem.id(text, "deposit");
    return DepositFile.newBuilder().setDeposit(db.one(Deposit.getDefaultInstance(), DEPOSIT + "WHERE d.id = :id", with("id", id)).orElseThrow(() -> Problem.gone("deposit")))
        .addAllClaims(db.list(Claim.getDefaultInstance(), ClaimDesk.CLAIM + "WHERE c.deposit_id = :id ORDER BY c.cents DESC LIMIT 100", with("id", id))).build();
  }

  @Transactional
  public Deposit settle(Reason q) {
    var d = store.need(DepositRow.class, q.getId(), "deposit");
    if (!d.status.equals("OFF")) throw Problem.clash("This deposit is settled already.");
    d.note = Problem.need(q.getText(), 300, "what the difference is", "text");
    d.status = "SETTLED";
    store.flush();
    outbox.log("Settled the deposit " + d.reference, "billing/payments");
    return deposit(q.getId()).getDeposit();
  }

  Invoices invoices(Find q) {
    var values = with("status", q.getStatus(), "clinic", ClaimDesk.idOrAll(q.getClinicId()), "q", q.getQ().strip(), "like", Text.like(q.getQ()), "today", Clock.today(), "size", PAGE, "skip", Math.max(0, q.getPage()) * PAGE);
    var some = "WHERE (CAST(:clinic AS uuid) IS NULL OR i.clinic_id = :clinic) AND (:q = '' OR i.patient_name ILIKE :like OR i.invoice_no ILIKE :like)";
    var where = some + " AND (:status = '' OR " + state() + " = :status)";
    int total = (int) db.number("SELECT count(*) FROM invoice i " + where, values);
    return Invoices.newBuilder().addAllRows(db.list(Invoice.getDefaultInstance(), INVOICE + where + " ORDER BY (i.paid_cents < i.cents) DESC, i.due_on DESC, i.invoice_no LIMIT :size OFFSET :skip", values)).setTotal(total).setPages(Math.ceilDiv(total, PAGE))
        .setOpenCents(db.number("SELECT coalesce(sum(i.cents - i.paid_cents), 0) FROM invoice i " + some, values)).setLateCents(db.number("SELECT coalesce(sum(i.cents - i.paid_cents), 0) FROM invoice i " + some + " AND i.due_on < :today", values)).build();
  }

  private Invoice invoice(UUID id) {
    return db.one(Invoice.getDefaultInstance(), INVOICE + "WHERE i.id = :id", with("id", id, "today", Clock.today())).orElseThrow(() -> Problem.gone("invoice"));
  }

  private static final Set<String> METHODS = Set.of("CARD", "CASH", "TRANSFER");

  @Transactional
  public Invoice pay(PaymentRequest q) {
    db.rows("SELECT id FROM invoice WHERE id = :id FOR UPDATE", with("id", Problem.id(q.getId(), "invoice")), (rs, n) -> n);
    var i = store.need(InvoiceRow.class, q.getId(), "invoice");
    if (q.getCents() <= 0 || q.getCents() > i.cents - i.paidCents) throw Problem.wrong("Enter an amount up to " + Text.usd(i.cents - i.paidCents) + ".", "cents");
    if (!METHODS.contains(q.getMethod())) throw Problem.wrong("Pick how it was paid.", "method");
    i.paidCents += q.getCents();
    book(i, q.getCents(), q);
    outbox.log("Took " + Text.usd(q.getCents()) + " from " + i.patientName, "billing/invoices");
    return invoice(i.id);
  }

  /** The money goes back the way it came. */
  @Transactional
  public Invoice refund(PaymentRequest q) {
    db.rows("SELECT id FROM invoice WHERE id = :id FOR UPDATE", with("id", Problem.id(q.getId(), "invoice")), (rs, n) -> n);
    var i = store.need(InvoiceRow.class, q.getId(), "invoice");
    if (q.getCents() <= 0 || q.getCents() > i.paidCents) throw Problem.wrong("Enter an amount up to " + Text.usd(i.paidCents) + ".", "cents");
    Problem.need(q.getNote(), 200, "a reason", "note");
    i.paidCents -= q.getCents();
    book(i, -q.getCents(), q);
    outbox.log("Gave " + Text.usd(q.getCents()) + " back to " + i.patientName, "billing/invoices");
    return invoice(i.id);
  }

  private void book(InvoiceRow i, long cents, PaymentRequest q) {
    db.run("INSERT INTO payment (id, invoice_id, cents, method, note, actor) VALUES (:id, :invoice, :cents, :method, :note, :actor)",
        with("id", UUID.randomUUID(), "invoice", i.id, "cents", cents, "method", METHODS.contains(q.getMethod()) ? q.getMethod() : "CARD", "note", q.getNote(), "actor", Caller.now().name()));
    // What a patient pays for a visit without insurance also settles its claim.
    var c = store.find(ClaimRow.class, i.claimId);
    if (c != null && c.payer.equals("SELF")) {
      c.paidCents = Math.clamp(c.paidCents + cents, 0, c.cents);
      c.status = c.paidCents == c.cents ? "PAID" : "SENT";
      c.paidOn = c.status.equals("PAID") ? Clock.today() : null;
    }
    store.flush();
  }

  PatientMoney forPatient(String text) {
    var values = with("id", Problem.id(text, "patient"), "today", Clock.today());
    var rows = db.list(Invoice.getDefaultInstance(), INVOICE + "WHERE i.patient_id = :id ORDER BY i.issued_on DESC LIMIT 40", values);
    return PatientMoney.newBuilder().addAllPayers(claims.payers()).addAllInvoices(rows).setOpenCents(rows.stream().mapToLong(i -> i.getCents() - i.getPaidCents()).sum())
        .addAllClaims(db.list(Claim.getDefaultInstance(), ClaimDesk.CLAIM + "WHERE c.patient_id = :id ORDER BY c.service_day DESC LIMIT 40", values).stream().map(ClaimDesk::withText).toList()).build();
  }

  static LocalDate friday(LocalDate day) {
    return day.plusDays(Math.floorMod(5 - day.getDayOfWeek().getValue(), 7));
  }

}
