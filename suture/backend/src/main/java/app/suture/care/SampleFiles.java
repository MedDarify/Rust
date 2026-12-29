package app.suture.care;

import static app.suture.common.Db.with;

import app.suture.care.Tables.VisitRow;
import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Store;
import app.suture.core.Clock;
import app.suture.core.Prices;
import app.suture.demo.Plan;
import app.suture.demo.Plan.Patient;
import app.suture.demo.Seed;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** The patient files of the sample practice. Everything in them is made up. */
@Component
class SampleFiles implements InitializingBean {
  record Drug(String name, String dose, String other, String how, String problem) {}

  record Lab(String name, String unit, double low, double high, double usual, double spread) {}

  private static final List<Drug> DRUGS = List.of(
      new Drug("Lisinopril", "10 mg", "20 mg", "Once a day in the morning", "High blood pressure"),
      new Drug("Metformin", "500 mg", "1000 mg", "Twice a day with food", "Type 2 diabetes"),
      new Drug("Atorvastatin", "20 mg", "40 mg", "Once a day in the evening", "High cholesterol"),
      new Drug("Amlodipine", "5 mg", "10 mg", "Once a day", "High blood pressure"),
      new Drug("Levothyroxine", "50 mcg", "75 mcg", "Once a day, before breakfast", "Low thyroid function"),
      new Drug("Omeprazole", "20 mg", "40 mg", "Once a day before a meal", "Acid reflux"),
      new Drug("Sertraline", "50 mg", "100 mg", "Once a day", "Anxiety"),
      new Drug("Apixaban", "5 mg", "2.5 mg", "Twice a day", "Irregular heartbeat"));
  private static final List<Lab> LABS = List.of(
      new Lab("Blood pressure, upper", "mmHg", 90, 135, 126, 11), new Lab("HbA1c", "%", 4, 6.4, 5.9, .7), new Lab("LDL cholesterol", "mg/dL", 40, 130, 112, 22), new Lab("Creatinine", "mg/dL", .6, 1.3, .95, .18));
  private static final String[][] ALLERGIES = {{"Penicillin", "Hives"}, {"Sulfa drugs", "Nausea"}, {"Peanuts", "Swelling"}, {"Latex", "Rash"}, {"Ibuprofen", "Stomach pain"}, {"Contrast dye", "Itching"}};
  private static final String[] ASKS = {"Can I take my tablets before the blood test?", "The pain came back last night. Should I come in sooner?", "My pharmacy says the prescription has run out.", "Could you send me the letter for my employer?", "I have a rash since Tuesday. Is that from the new tablets?", "What time should I stop eating before the scan?"};
  private static final Map<String, String[]> NOTES = Map.of(
      "FOLLOW_UP", new String[] {"Feels better than last time. Sleeps through most nights and walks every day.", "Looks well. Heart and lungs sound normal.", "Getting better as expected.", "Go on as before. Come back in three months."},
      "CHECKUP", new String[] {"No complaints. Here for the yearly check-up.", "Weight and blood pressure taken. Nothing unusual found.", "Healthy for this age.", "Repeat the blood panel. Next check-up in a year."},
      "NEW_PATIENT", new String[] {"First visit. Tired for some weeks and often thirsty.", "Alert. Skin and eyes normal.", "Tiredness, cause not clear yet.", "Blood panel ordered. Talk about the results in two weeks."},
      "LAB", new String[] {"Here for a blood sample. Has not eaten since last night.", "Sample taken from the left arm without trouble.", "Sample sent to the lab.", "Results within three days."},
      "PROCEDURE", new String[] {"Knee pain when climbing stairs, for two months.", "Swelling on the inner side of the right knee.", "Worn joint in the right knee.", "Injection given. Rest for two days, then move as usual."},
      "IMAGING", new String[] {"Sent for a scan because the pain does not go away.", "Scan taken. The patient lay still and the pictures are clear.", "Pictures sent for reading.", "The reading follows within two days."});

  private final Db db;
  private final Store store;
  private final Seed seed;
  private final Visits visits;
  private final TransactionTemplate tx;
  private final boolean simulate;

  SampleFiles(Db db, Store store, Seed seed, Visits visits, TransactionTemplate tx, @Value("${suture.simulate}") boolean simulate) {
    this.db = db;
    this.store = store;
    this.seed = seed;
    this.visits = visits;
    this.tx = tx;
    this.simulate = simulate && seed.isDemo();
  }

  @Override
  public void afterPropertiesSet() {
    seed.withPlan(this::load);
  }

  private void load(Plan plan) {
    var dice = new Random(99);
    var last = new HashMap<UUID, LocalDate>();
    var next = new HashMap<UUID, LocalDate>();
    for (var b : plan.bookings) {
      if (b.seen()) last.put(b.patient().id(), b.day());
      if (b.status().equals("BOOKED")) next.put(b.patient().id(), b.day());
    }
    var rows = new ArrayList<Object[]>();
    for (var p : plan.patients) {
      var seen = last.get(p.id());
      // Most people should come again. Those with a booking are not overdue.
      boolean again = seen != null && !next.containsKey(p.id()) && dice.nextDouble() < .3;
      rows.add(new Object[] {p.id(), p.no(), p.name(), Date.valueOf(p.born()), p.sex(), p.phone(), p.email(), p.payer().code(), p.member(), p.clinic().id(), Date.valueOf(p.since()), seen == null ? null : Date.valueOf(seen), again ? Date.valueOf(seen.plusDays(90)) : null});
    }
    db.fill("INSERT INTO patient (id, record_no, name, born, sex, phone, email, payer, member_no, clinic_id, since, last_visit, follow_up) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows);
    var drugs = files(plan, last, dice);
    visitRows(plan, drugs, dice);
    db.run("ANALYZE", with());
  }

  /** Allergies, medicines, problems, results and messages. Returns the first medicine of each patient. */
  private Map<UUID, Drug> files(Plan plan, Map<UUID, LocalDate> last, Random dice) {
    var first = new HashMap<UUID, Drug>();
    var allergies = new ArrayList<Object[]>();
    var medicines = new ArrayList<Object[]>();
    var problems = new ArrayList<Object[]>();
    var results = new ArrayList<Object[]>();
    var messages = new ArrayList<Object[]>();
    for (var p : plan.patients) {
      int age = p.born().until(plan.today).getYears();
      for (int i = 0; i < 2; i++) if (dice.nextDouble() < .17) {
        var a = ALLERGIES[(dice.nextInt(3) * 2 + i)];
        allergies.add(new Object[] {UUID.randomUUID(), p.id(), a[0], a[1], String.valueOf(2005 + dice.nextInt(18))});
      }
      int many = age > 60 ? 1 + dice.nextInt(3) : age > 35 ? dice.nextInt(3) : dice.nextInt(12) == 0 ? 1 : 0;
      int from = dice.nextInt(DRUGS.size());
      for (int i = 0; i < many; i++) {
        var d = DRUGS.get((from + i * 3) % DRUGS.size());
        if (i == 0) first.put(p.id(), d);
        int left = dice.nextInt(110) + (dice.nextInt(45) == 0 ? -4 : 6);
        medicines.add(new Object[] {UUID.randomUUID(), p.id(), d.name(), d.dose(), d.how(), Date.valueOf(plan.today.plusDays(left)), dice.nextInt(4)});
        problems.add(new Object[] {UUID.randomUUID(), p.id(), d.problem(), String.valueOf(2008 + dice.nextInt(17))});
      }
      var seen = last.get(p.id());
      if (seen != null && seen.isAfter(plan.today.minusDays(200)) && (many > 0 || dice.nextInt(4) == 0)) labs(p, seen, plan.today, results, dice);
      if (dice.nextInt(160) == 0) messages.add(new Object[] {UUID.randomUUID(), p.id(), true, ASKS[dice.nextInt(ASKS.length)], Timestamp.from(Clock.at(plan.today.minusDays(dice.nextInt(3)), 420 + dice.nextInt(80))), p.name()});
    }
    scans(plan, results);
    db.fill("INSERT INTO allergy (id, patient_id, name, reaction, year) VALUES (?, ?, ?, ?, ?)", allergies);
    db.fill("INSERT INTO medicine (id, patient_id, name, dose, how, runs_out, refills) VALUES (?, ?, ?, ?, ?, ?, ?)", medicines);
    db.fill("INSERT INTO problem (id, patient_id, name, since) VALUES (?, ?, ?, ?)", problems);
    db.fill("INSERT INTO test_result (id, patient_id, name, kind, value, unit, low, high, taken_on, reading, seen_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", results);
    db.fill("INSERT INTO message (id, patient_id, from_patient, body, at, author) VALUES (?, ?, ?, ?, ?, ?)", messages);
    return first;
  }

  private static void labs(Patient p, LocalDate seen, LocalDate today, List<Object[]> out, Random dice) {
    for (var lab : LABS) {
      if (dice.nextInt(3) == 0) continue;
      double base = lab.usual() + dice.nextGaussian() * lab.spread();
      for (int i = 5; i >= 0; i--) {
        var day = seen.minusDays(i * 62L);
        double value = Math.max(lab.low() * .8, base + dice.nextGaussian() * lab.spread() * .35 + i * lab.spread() * .08);
        double shown = lab.high() > 50 ? Math.round(value) : Math.round(value * 10) / 10.0;
        boolean open = i == 0 && seen.isAfter(today.minusDays(3)) && dice.nextInt(4) == 0;
        out.add(new Object[] {UUID.randomUUID(), p.id(), lab.name(), "LAB", shown, lab.unit(), lab.low(), lab.high(), Date.valueOf(day), "", open ? "" : "Dr. Leila Haddad"});
      }
    }
  }

  private static void scans(Plan plan, List<Object[]> out) {
    var readings = Map.of("I-71", "Small tear on the inner side. No fracture.", "I-72", "Lungs clear. No sign of a clot.", "I-73", "Slightly narrowed space between two discs.", "I-74", "Size and shape as expected.");
    for (var b : plan.bookings) {
      if (!b.seen() || !b.service().kind().equals("IMAGING") || b.day().equals(plan.today)) continue;
      boolean open = b.day().isAfter(plan.today.minusDays(5)) && Math.floorMod(b.id().hashCode(), 3) == 0;
      out.add(new Object[] {UUID.randomUUID(), b.patient().id(), b.service().name(), "IMAGING", null, "", null, null, Date.valueOf(b.day()), readings.get(b.service().code()), open ? "" : b.staff().name()});
    }
  }

  private void visitRows(Plan plan, Map<UUID, Drug> drugs, Random dice) {
    var rows = new ArrayList<Object[]>();
    int differ = 0;
    for (var b : plan.bookings) {
      if (!b.seen() && !b.status().equals("IN_ROOM")) continue;
      var text = NOTES.get(b.service().kind());
      var drug = drugs.get(b.patient().id());
      boolean signed = b.seen() && b.noted();
      var plans = text[3];
      if (drug != null && !b.service().kind().equals("LAB")) {
        // In a few open notes the dose differs from the medicine list, so there is something to settle.
        boolean wrong = !signed && differ < 9 && dice.nextInt(3) == 0;
        if (wrong) differ++;
        plans = "Go on with " + drug.name() + " " + (wrong ? drug.other() : drug.dose()) + ". " + text[3];
      }
      boolean begun = signed || !b.day().equals(plan.today) || dice.nextInt(4) > 0;
      var at = Clock.at(b.day(), b.start());
      rows.add(new Object[] {b.id(), b.patient().id(), b.staff().id(), b.staff().name(), b.clinic().id(), Timestamp.from(at), b.service().kind(), b.service().name(), signed ? "SIGNED" : "DRAFT",
          begun ? text[0] : "", begun ? text[1] : "", signed || dice.nextInt(3) > 0 ? text[2] : "", signed || begun ? plans : "", b.service().code(), signed ? b.staff().name() : "", signed ? Timestamp.from(at.plusSeconds(5400)) : null});
    }
    db.fill("INSERT INTO visit (id, patient_id, staff_id, staff_name, clinic_id, at, kind, reason, status, story, findings, assessment, plan, service_code, signed_by, signed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows);
  }

  /** The clinicians of the sample practice finish most of the notes of the days before, so the pile stays small. */
  @Scheduled(fixedDelay = 120_000, initialDelay = 60_000)
  public void signOld() {
    if (!simulate) return;
    var ids = db.rows("SELECT id FROM visit WHERE status = 'DRAFT' AND story = '' AND plan = '' AND version = 0 AND at < now() - interval '3 hours' ORDER BY at LIMIT 200", with(), (rs, n) -> rs.getObject(1, UUID.class));
    for (var id : ids) {
      if (Math.floorMod(id.hashCode(), 25) == 0) continue;
      tx.executeWithoutResult(s -> {
        var v = store.find(VisitRow.class, id);
        var text = NOTES.getOrDefault(Prices.service(v.serviceCode).kind(), NOTES.get("FOLLOW_UP"));
        v.story = text[0];
        v.findings = text[1];
        v.assessment = text[2];
        v.plan = text[3];
        Caller.run(new Caller("", v.staffName, ""), () -> {
          visits.seal(v, v.staffName);
          return null;
        });
      });
    }
  }
}
