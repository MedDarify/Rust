package app.suture.billing;

import static app.suture.common.Db.with;

import app.suture.billing.Tables.ClaimRow;
import app.suture.common.Db;
import app.suture.common.Store;
import app.suture.core.Clock;
import app.suture.core.Prices;
import app.suture.demo.Plan;
import app.suture.demo.Plan.ClaimSeed;
import app.suture.demo.Practice;
import app.suture.demo.Seed;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** The books of the sample practice. With SIMULATE its payers also answer by themselves. */
@Component
class SampleBooks implements InitializingBean {
  private final Db db;
  private final Store store;
  private final Seed seed;
  private final ClaimDesk claims;
  private final boolean simulate;

  SampleBooks(Db db, Store store, Seed seed, ClaimDesk claims, @Value("${suture.simulate}") boolean simulate) {
    this.db = db;
    this.store = store;
    this.seed = seed;
    this.claims = claims;
    this.simulate = simulate && seed.isDemo();
  }

  @Override
  public void afterPropertiesSet() {
    seed.withPlan(this::load);
  }

  private static LocalDate paidOn(ClaimSeed c) {
    return c.recovered() != null ? c.recovered() : c.answered();
  }

  private void load(Plan plan) {
    var deposits = deposits(plan);
    var rows = new ArrayList<Object[]>();
    var invoices = new ArrayList<Object[]>();
    int n = 0;
    for (var c : plan.claims) {
      var b = c.booking();
      var payer = b.patient().payer();
      boolean paid = c.status().equals("PAID");
      var deposit = paid && !payer.code().equals("SELF") ? deposits.get(payer.code() + Money.friday(paidOn(c))) : null;
      rows.add(new Object[] {c.id(), c.no(), b.id(), b.patient().id(), b.patient().name(), b.clinic().id(), b.staff().name(), payer.code(), b.patient().member(), b.service().code(), b.service().name(), b.service().kind(), Date.valueOf(b.day()),
          (long) c.cents(), paid ? (long) c.cents() : 0L, c.status(), c.denial(), c.authNo(), b.noted(), day(c.sent()), day(c.answered()), day(c.appealBy()), day(c.reworked()), day(c.recovered()), paid ? day(paidOn(c)) : null, deposit});
      if (payer.code().equals("SELF") && c.sent() != null) {
        long part = paid ? c.cents() : Math.floorMod(c.id().hashCode(), 5) == 0 ? c.cents() / 2 : 0;
        invoices.add(new Object[] {UUID.randomUUID(), "IN-" + (30_000 + n++), c.id(), b.patient().id(), b.patient().name(), b.clinic().id(), b.service().name(), (long) c.cents(), part, day(c.sent()), day(c.sent().plusDays(30))});
      } else if (paid && Math.floorMod(c.id().hashCode(), 9) == 0) {
        boolean open = paidOn(c).isAfter(plan.today.minusDays(40)) && Math.floorMod(c.id().hashCode(), 2) == 0;
        invoices.add(new Object[] {UUID.randomUUID(), "IN-" + (30_000 + n++), c.id(), b.patient().id(), b.patient().name(), b.clinic().id(), "Your part of: " + b.service().name(), 3_500L, open ? 0L : 3_500L, day(paidOn(c)), day(paidOn(c).plusDays(30))});
      }
    }
    db.fill("INSERT INTO claim (id, claim_no, appointment_id, patient_id, patient_name, clinic_id, staff_name, payer, member_no, service_code, service, kind, service_day, cents, paid_cents, status, denial, auth_no, has_note, sent_on, answered_on, appeal_by, reworked_on, recovered_on, paid_on, deposit_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows);
    db.fill("INSERT INTO invoice (id, invoice_no, claim_id, patient_id, patient_name, clinic_id, about, cents, paid_cents, issued_on, due_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", invoices);
    history(plan);
    db.run("ANALYZE", with());
  }

  private static Date day(LocalDate d) {
    return d == null ? null : Date.valueOf(d);
  }

  /** Each payer sends one deposit a week. Three of the last ones are not what the claims add up to. */
  private Map<String, UUID> deposits(Plan plan) {
    var sums = new LinkedHashMap<String, Long>();
    for (var c : plan.claims) {
      var payer = c.booking().patient().payer().code();
      if (c.status().equals("PAID") && !payer.equals("SELF")) sums.merge(payer + Money.friday(paidOn(c)), (long) c.cents(), Long::sum);
    }
    var ids = new HashMap<String, UUID>();
    var rows = new ArrayList<Object[]>();
    var last = Money.friday(plan.today).minusWeeks(1);
    var off = Map.of("ADVANTAGE" + last, -31_100L, "MEDICAID" + last.minusWeeks(1), -9_400L, "CRESTLINE" + last.minusWeeks(2), 12_800L);
    sums.forEach((key, cents) -> {
      var payer = key.substring(0, key.length() - 10);
      var friday = LocalDate.parse(key.substring(key.length() - 10));
      // This week's deposit has not arrived yet.
      if (friday.isAfter(plan.today)) return;
      var id = Practice.id("deposit:" + key);
      ids.put(key, id);
      long arrived = Math.max(1, cents + off.getOrDefault(key, 0L));
      rows.add(new Object[] {id, "DEP-" + payer + "-" + friday.toString().replace("-", "").substring(2), payer, Date.valueOf(friday), arrived, cents, arrived == cents ? "MATCHED" : "OFF"});
    });
    db.fill("INSERT INTO deposit (id, reference, payer, day, cents, expected, status) VALUES (?, ?, ?, ?, ?, ?, ?)", rows);
    return ids;
  }

  private void history(Plan plan) {
    var rows = new ArrayList<Object[]>();
    for (var c : plan.claims) {
      // Older claims are closed, and nobody looks up their steps.
      if (c.booking().day().isBefore(plan.today.minusDays(120))) continue;
      var payer = c.booking().patient().payer().name();
      add(rows, c, c.booking().day(), "Written from the visit", "Suture", "plain");
      add(rows, c, c.sent(), "Sent to " + payer, "Priya Raman", "plain");
      if (!c.denial().isEmpty()) add(rows, c, c.answered(), "Refused: " + Prices.DENIALS.get(c.denial()), payer, "bad");
      add(rows, c, c.reworked(), "Corrected and sent again", "Priya Raman", "plain");
      if (c.status().equals("PAID")) add(rows, c, paidOn(c), "Paid in full", payer, "good");
    }
    db.fill("INSERT INTO claim_event (claim_id, at, text, actor, tone) VALUES (?, ?, ?, ?, ?)", rows);
  }

  private static void add(List<Object[]> rows, ClaimSeed c, LocalDate day, String text, String actor, String tone) {
    if (day != null) rows.add(new Object[] {c.id(), Timestamp.from(Clock.at(day, 1000 + rows.size() % 50)), text, actor, tone});
  }

  /** Payers answer when their usual time is over. Most say yes. */
  @Scheduled(fixedDelay = 300_000, initialDelay = 90_000)
  @Transactional
  public void answer() {
    if (!simulate) return;
    var today = Clock.today();
    for (var payer : Prices.PAYERS) {
      if (payer.code().equals("SELF")) continue;
      var due = db.rows("SELECT id FROM claim WHERE payer = :payer AND ((status = 'SENT' AND sent_on <= CAST(:today AS date) - :days) OR (status = 'APPEALED' AND reworked_on <= CAST(:today AS date) - 19)) LIMIT 200",
          with("payer", payer.code(), "today", today, "days", payer.days() + 6), (rs, n) -> rs.getObject(1, UUID.class));
      for (var id : due) {
        var c = store.find(ClaimRow.class, id);
        boolean appeal = c.status.equals("APPEALED");
        int luck = Math.floorMod(id.hashCode(), 100);
        if (luck < (appeal ? 64 : 94)) {
          c.status = "PAID";
          c.paidCents = c.cents;
          c.paidOn = today;
          if (appeal) c.recoveredOn = today;
          claims.note(id, "Paid in full", "good");
        } else if (appeal) {
          c.status = "LOST";
          claims.note(id, "The appeal was refused", "bad");
        } else {
          c.status = "DENIED";
          c.denial = luck % 2 == 0 ? "MEMBER" : "NOTE";
          c.appealBy = today.plusDays(60);
          claims.note(id, "Refused: " + Prices.DENIALS.get(c.denial), "bad");
        }
        if (c.answeredOn == null) c.answeredOn = today;
      }
    }
  }
}
