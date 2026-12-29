package app.suture.insights;

import static app.suture.common.Db.with;
import static app.suture.insights.Facts.fact;
import static app.suture.insights.Facts.nameOf;
import static app.suture.insights.Facts.slice;
import static app.suture.insights.Facts.sure;

import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Outbox;
import app.suture.common.Peers;
import app.suture.common.Problem;
import app.suture.core.Access;
import app.suture.core.Clock;
import app.suture.core.Prices;
import app.suture.core.Text;
import app.suture.proto.Clinic;
import app.suture.proto.FillRequest;
import app.suture.proto.Find;
import app.suture.proto.Finding;
import app.suture.proto.FindingDecision;
import app.suture.proto.Ids;
import app.suture.proto.Node;
import app.suture.proto.Rule;
import app.suture.proto.Rules;
import io.grpc.StatusRuntimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.locks.ReentrantLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Looks at the numbers of the other services every few minutes. A finding says what was measured, what is only likely
 * and what nobody can prove, and it never does anything by itself.
 */
@Component
class Findings implements InitializingBean {
  private static final Logger LOG = LoggerFactory.getLogger(Findings.class);
  private static final String MEASURED = "MEASURED";
  private static final String LIKELY = "LIKELY";
  private static final String UNPROVEN = "UNPROVEN";

  record About(String name, String about, String unit, double limit) {}

  static final Map<String, About> RULES = new java.util.LinkedHashMap<>();

  static {
    RULES.put("DENIALS", new About("One payer refuses more", "One payer refuses more claims at one clinic than the month before, for one reason.", "more claims than before", 8));
    RULES.put("UNBILLED", new About("Visits nobody billed", "Visits are over, their notes are signed, and the claims were never sent.", "claims", 10));
    RULES.put("THIN_DAY", new About("A thin day ahead", "A day in the next week has far fewer visits than is usual for that weekday.", "% of the usual visits", 60));
    RULES.put("NO_SHOWS", new About("Days people miss", "On one weekday patients miss their visits much more often than on the others.", "% more than on average", 30));
    RULES.put("NOTES", new About("Notes without a signature", "Signed notes are missing for so long that claims have to wait for them.", "days", 4));
    RULES.put("DEPOSITS", new About("Deposits that don't match", "A payer sent more or less than its claims add up to.", "deposits", 1));
    RULES.put("LICENCES", new About("Licences that run out", "The licence of someone who sees patients runs out soon.", "days ahead", 45));
  }

  private final Db db;
  private final Facts facts;
  private final Peers peers;
  private final Outbox outbox;
  private final TransactionTemplate tx;
  private final ReentrantLock busy = new ReentrantLock();

  Findings(Db db, Facts facts, Outbox outbox, TransactionTemplate tx) {
    this.db = db;
    this.facts = facts;
    this.peers = facts.peers;
    this.outbox = outbox;
    this.tx = tx;
  }

  @Override
  public void afterPropertiesSet() {
    RULES.forEach((kind, r) -> db.run("INSERT INTO rule (kind, limit_value) VALUES (:kind, :limit) ON CONFLICT DO NOTHING", with("kind", kind, "limit", r.limit())));
  }

  /** The round without a person. The first ones may come before the other services are up. */
  @Scheduled(fixedDelay = 300_000, initialDelay = 8_000)
  public void round() {
    for (int i = 0; i < 8; i++) {
      try {
        look();
        return;
      } catch (StatusRuntimeException e) {
        LOG.info("A service does not answer yet: {}", e.getStatus().getCode());
        try {
          Thread.sleep(Duration.ofSeconds(5));
        } catch (InterruptedException x) {
          Thread.currentThread().interrupt();
          return;
        }
      }
    }
  }

  private record Limit(boolean active, double value) {}

  void look() {
    busy.lock();
    try {
      var limits = new java.util.HashMap<String, Limit>();
      db.rows("SELECT kind, active, limit_value FROM rule", with(), (rs, n) -> limits.put(rs.getString(1), new Limit(rs.getBoolean(2), rs.getDouble(3))));
      var clinics = facts.clinics();
      var found = new ArrayList<Map.Entry<String, Finding>>();
      limits.forEach((kind, limit) -> {
        if (limit.active()) found.addAll(find(kind, limit.value(), clinics));
      });
      var month = Facts.month(Facts.lastMonth(), "");
      int claims = peers.billing.getMonth(month).getFlow().getClaims();
      int bookings = peers.schedule.getFlow(month).getBooked();
      tx.executeWithoutResult(s -> {
        keep(found);
        db.run("INSERT INTO look (id, at, claims, bookings) VALUES (1, now(), :claims, :bookings) ON CONFLICT (id) DO UPDATE SET at = now(), claims = :claims, bookings = :bookings", with("claims", claims, "bookings", bookings));
      });
    } finally {
      busy.unlock();
    }
  }

  private void keep(List<Map.Entry<String, Finding>> found) {
    var keys = new HashSet<String>(List.of("-"));
    for (var f : found) {
      keys.add(f.getKey());
      var values = with("id", UUID.randomUUID(), "kind", f.getValue().getKind(), "key", f.getKey(), "body", Json.write(f.getValue()));
      if (db.run("UPDATE finding SET body = :body, seen_at = now() WHERE key = :key AND status = 'OPEN'", values) > 0) continue;
      // Someone said no to this one, or did it just now. It stays quiet for two weeks.
      if (db.number("SELECT count(*) FROM finding WHERE key = :key AND status IN ('DISMISSED', 'DONE') AND decided_at > now() - interval '14 days'", values) > 0) continue;
      db.run("INSERT INTO finding (id, kind, key, body) VALUES (:id, :kind, :key, :body)", values);
    }
    db.run("UPDATE finding SET status = 'SOLVED', decided_at = now() WHERE status = 'OPEN' AND key NOT IN (:keys)", with("keys", keys));
  }

  private List<Map.Entry<String, Finding>> find(String kind, double limit, List<Clinic> clinics) {
    return switch (kind) {
      case "DENIALS" -> denials(limit, clinics);
      case "UNBILLED" -> unbilled(limit);
      case "THIN_DAY" -> thinDays(limit, clinics);
      case "NO_SHOWS" -> noShows(limit);
      case "NOTES" -> notes(limit);
      case "DEPOSITS" -> deposits(limit);
      case "LICENCES" -> licences(limit);
      default -> List.of();
    };
  }

  private static Finding.Builder start(String kind, String area, String basis) {
    return Finding.newBuilder().setKind(kind).setArea(area).setBasis(basis);
  }

  private static Node node(String id, String parent, String label, String value, String level) {
    return Node.newBuilder().setId(id).setParent(parent).setLabel(label).setValue(value).setLevel(level).build();
  }

  private List<Map.Entry<String, Finding>> denials(double limit, List<Clinic> clinics) {
    var out = new ArrayList<Map.Entry<String, Finding>>();
    var m = Facts.lastMonth();
    var now = peers.billing.getMonth(Facts.month(m, ""));
    var before = peers.billing.getMonth(Facts.month(m.minusMonths(1), ""));
    for (var why : now.getWhyList()) {
      int old = before.getWhyList().stream().filter(w -> w.getClinicId().equals(why.getClinicId()) && w.getPayer().equals(why.getPayer()) && w.getDenial().equals(why.getDenial())).mapToInt(app.suture.proto.Why::getClaims).sum();
      if (why.getClaims() - old < limit) continue;
      var clinic = nameOf(clinics, why.getClinicId());
      var payer = Prices.payer(why.getPayer()).name();
      var appeals = peers.billing.getAppeals(Find.newBuilder().setClinicId(why.getClinicId()).setPayer(why.getPayer()).build());
      var comparison = peers.billing.compare(Facts.month(m, why.getClinicId()));
      int kinds = comparison.getKindsList().stream().mapToInt(k -> (int) k.getValue()).sum();
      var top = comparison.getKindsCount() > 0 ? comparison.getKinds(0) : null;
      var f = start("DENIALS", "billing", "OBSERVED").setClinicId(why.getClinicId()).setCents(why.getCents())
          .setTitle(payer + " refused " + why.getClaims() + " claims at " + clinic + ", up from " + old)
          .setSummary(Text.usd(why.getCents()) + " of " + Facts.monthName(m) + " is unpaid for one reason: " + Prices.DENIALS.get(why.getDenial()).toLowerCase() + ".")
          .setImpact(Text.usd(why.getCents()))
          .addFacts(fact("Refused in " + Facts.monthName(m), why.getClaims() + " claims", Text.usd(why.getCents()), "billing/claims?status=DENIED&payer=" + why.getPayer() + "&clinic=" + why.getClinicId()))
          .addFacts(fact("Refused in " + Facts.monthName(m.minusMonths(1)), old + " claims", "Same payer, clinic and reason", ""))
          .addFacts(fact("Approval number in our files", (appeals.getReadyCount() + appeals.getHeldCount()) + " claims", "It was left off the claim", "billing/appeals?clinic=" + why.getClinicId()))
          .addFacts(fact("Without a signed note", appeals.getHeldCount() + " claims", "They wait until the note is signed", ""));
      if (top != null && kinds > 0) f.addFacts(fact("Kind of visit", Math.round(top.getValue() * 100 / kinds) + "% " + top.getKey().toLowerCase().replace('_', ' '), "Of the refused claims", ""));
      f.addSure(sure(Text.usd(why.getCents()) + " is unpaid because of these denials", MEASURED, 1))
          .addSure(sure("The payer began to ask for the number", LIKELY, .65))
          .addSure(sure("The front desk skipped a step", UNPROVEN, .3))
          .setUnproven("Nobody records why the number was left off, so Suture can't say.")
          .addMap(node("a", "", "Unpaid at " + clinic, Text.usd(why.getCents()), MEASURED))
          .addMap(node("b", "a", payer, why.getClaims() + " refused", MEASURED))
          .addMap(node("c", "b", Prices.DENIALS.get(why.getDenial()), (appeals.getReadyCount() + appeals.getHeldCount()) + " numbers found", MEASURED))
          .addMap(node("d", "b", "The payer checks it since last month", "", LIKELY))
          .addMap(node("e", "c", "Appeal with the number", appeals.getReadyCount() + " ready", MEASURED))
          .setChartTitle("Refused claims each week, all payers").addAllChart(comparison.getDenialsList())
          .setAction(appeals.getReadyCount() > 0 ? "Review " + Text.plural(appeals.getReadyCount(), "appeal") : "See the claims")
          .setTarget(appeals.getReadyCount() > 0 ? "billing/appeals?clinic=" + why.getClinicId() : "billing/claims?status=DENIED&clinic=" + why.getClinicId());
      out.add(Map.entry("DENIALS:" + m + why.getClinicId() + why.getPayer() + why.getDenial(), f.build()));
    }
    return out;
  }

  /** Written, signed and still here after five days. */
  private List<app.suture.proto.Claim> forgotten() {
    var out = new ArrayList<app.suture.proto.Claim>();
    var q = Find.newBuilder().setStatus("DRAFT").setTo(Clock.today().minusDays(6).toString());
    for (int page = 0; page < 8; page++) {
      var rows = peers.billing.listClaims(q.setPage(page).build());
      rows.getRowsList().stream().filter(app.suture.proto.Claim::getHasNote).forEach(out::add);
      if (page + 1 >= rows.getPages()) break;
    }
    return out;
  }

  private List<Map.Entry<String, Finding>> unbilled(double limit) {
    var rows = forgotten();
    if (rows.size() < limit) return List.of();
    long cents = rows.stream().mapToLong(app.suture.proto.Claim::getCents).sum();
    var oldest = LocalDate.parse(rows.getLast().getServiceDay());
    var f = start("UNBILLED", "billing", "OBSERVED").setCents(cents).setImpact(Text.usd(cents))
        .setTitle(rows.size() + " finished visits were never billed")
        .setSummary("The notes are signed and the claims are written. Nobody sent them. The oldest is from " + Text.day(oldest) + ".")
        .addFacts(fact("Claims that wait", String.valueOf(rows.size()), Text.usd(cents), "billing/claims?status=DRAFT"))
        .addFacts(fact("Oldest visit", Text.day(oldest), "", "")).addFacts(fact("Left out", "Visits of the last 5 days", "They are on their way", ""))
        .addSure(sure("These claims were not sent", MEASURED, 1)).addSure(sure("They would be paid like the others", LIKELY, .7))
        .addMap(node("a", "", "Finished visits", String.valueOf(rows.size()), MEASURED)).addMap(node("b", "a", "Note signed, claim written", Text.usd(cents), MEASURED)).addMap(node("c", "b", "Send them", "", MEASURED))
        .setAction("Send " + Text.plural(rows.size(), "claim")).setTarget("SEND_CLAIMS").setUnproven("Suture does not know why they were left.");
    return List.of(Map.entry("UNBILLED", f.build()));
  }

  private List<Map.Entry<String, Finding>> thinDays(double limit, List<Clinic> clinics) {
    var out = new ArrayList<Map.Entry<String, Finding>>();
    var load = peers.schedule.getLoad(Find.getDefaultInstance()).getDaysList();
    for (var d : load) {
      var day = LocalDate.parse(d.getDay());
      if (day.isAfter(Clock.today().plusDays(7)) || d.getUsual() < 10 || d.getBooked() * 100.0 / d.getUsual() >= limit) continue;
      var plan = peers.schedule.fillDay(FillRequest.newBuilder().setClinicId(d.getClinicId()).setDay(d.getDay()).build());
      var clinic = nameOf(clinics, d.getClinicId());
      var f = start("THIN_DAY", "schedule", "FORECAST").setClinicId(d.getClinicId())
          .setTitle(Text.weekday(day) + " at " + clinic + " has " + d.getBooked() + " visits. Usual is " + d.getUsual())
          .setSummary(plan.getStepsCount() > 0 ? Text.plural(plan.getStepsCount(), "person", "people") + " on the waitlist would fit into the free times." : "Nobody on the waitlist fits into the free times.")
          .setImpact(Text.plural((long) d.getUsual() - d.getBooked(), "visit") + " short")
          .addFacts(fact("Booked now", String.valueOf(d.getBooked()), "", "appointments?day=" + day + "&clinic=" + d.getClinicId()))
          .addFacts(fact("Usual on this weekday", d.getLow() + " to " + d.getHigh(), "The last ten weeks", ""))
          .addFacts(fact("On the waitlist of " + clinic, String.valueOf(plan.getStepsCount()), "Who fit into a free time", "appointments/waitlist"))
          .addSure(sure("This many are booked today", MEASURED, 1)).addSure(sure("The day stays below the usual range", LIKELY, .75)).addSure(sure("Everyone on the waitlist can come", UNPROVEN, .4))
          .setUnproven("The people on the waitlist have not been asked yet. Call them to confirm.")
          .addMap(node("a", "", "Free times", String.valueOf(d.getUsual() - d.getBooked()), MEASURED)).addMap(node("b", "a", "Waitlist", plan.getStepsCount() + " fit", MEASURED)).addMap(node("c", "b", "Book them", "", LIKELY))
          .setChartTitle("Visits booked at " + clinic + " over the next days");
      load.stream().filter(x -> x.getClinicId().equals(d.getClinicId())).limit(8).forEach(x -> f.addChart(slice(x.getDay(), "", x.getBooked(), x.getUsual())));
      f.setAction(plan.getStepsCount() > 0 ? "Book " + Text.plural(plan.getStepsCount(), "visit") : "Open the day").setTarget(plan.getStepsCount() > 0 ? "FILL_DAY:" + d.getClinicId() + ":" + day : "appointments?day=" + day + "&clinic=" + d.getClinicId());
      out.add(Map.entry("THIN_DAY:" + d.getClinicId() + day, f.build()));
    }
    return out;
  }

  private List<Map.Entry<String, Finding>> noShows(double limit) {
    var days = peers.schedule.getPulse(Find.getDefaultInstance()).getNoShowDaysList();
    double visits = days.stream().mapToDouble(app.suture.proto.Slice::getOther).sum();
    if (visits < 200) return List.of();
    double all = days.stream().mapToDouble(d -> d.getValue() * d.getOther()).sum() / visits;
    var worst = days.stream().max(java.util.Comparator.comparingDouble(app.suture.proto.Slice::getValue)).orElseThrow();
    if (all == 0 || (worst.getValue() / all - 1) * 100 < limit) return List.of();
    var name = Facts.weekday(Integer.parseInt(worst.getKey()));
    var f = start("NO_SHOWS", "schedule", "OBSERVED").setTitle("On " + name + "s " + Text.percent(worst.getValue()) + " of patients don't come")
        .setSummary("Over all days it is " + Text.percent(all) + ". A call on the day before is the usual answer.").setImpact(Text.percent(worst.getValue()))
        .addFacts(fact("Missed on " + name + "s", Text.percent(worst.getValue()), Text.plural(Math.round(worst.getOther()), "visit") + " in half a year", "reports"))
        .addFacts(fact("Missed on all days", Text.percent(all), Text.plural(Math.round(visits), "visit"), ""))
        .addSure(sure("More people miss their visit on " + name + "s", MEASURED, 1)).addSure(sure("It goes on like this", LIKELY, .7)).addSure(sure("A call would help", UNPROVEN, .45))
        .setUnproven("Suture has never tried reminders here, so it can't say how much they help.")
        .addMap(node("a", "", "Missed visits", Text.percent(all), MEASURED)).addMap(node("b", "a", name + "s", Text.percent(worst.getValue()), MEASURED)).addMap(node("c", "b", "Call the day before", "", UNPROVEN))
        .setChartTitle("Share of patients who did not come, by weekday").setAction("See the numbers").setTarget("reports");
    days.forEach(d -> f.addChart(slice(d.getKey(), Facts.weekday(Integer.parseInt(d.getKey())).substring(0, 3), Math.round(d.getValue() * 1000) / 10.0, 0)));
    return List.of(Map.entry("NO_SHOWS:" + worst.getKey(), f.build()));
  }

  private List<Map.Entry<String, Finding>> notes(double limit) {
    var work = peers.care.getWork(Find.getDefaultInstance());
    long old = work.getOpenList().stream().filter(v -> Duration.between(Instant.parse(v.getAt()), Instant.now()).toDays() >= limit).count();
    if (old < 1) return List.of();
    var f = start("NOTES", "clinical", "OBSERVED").setTitle(Text.plural(old, "visit note has", "visit notes have") + " waited more than " + (int) limit + " days for a signature")
        .setSummary("A claim can't go out without a signed note. The oldest has waited " + Text.plural(work.getOldestDays(), "day") + ".").setImpact(Text.plural(old, "note"))
        .addFacts(fact("Open notes", String.valueOf(work.getOpenTotal()), "Of all days", "clinical")).addFacts(fact("Signed in the last 7 days", String.valueOf(work.getSignedWeek()), "", ""))
        .addSure(sure("These notes are not signed", MEASURED, 1)).addSure(sure("Their claims wait for it", MEASURED, 1))
        .addMap(node("a", "", "Open notes", String.valueOf(work.getOpenTotal()), MEASURED)).addMap(node("b", "a", "Too old", String.valueOf(old), MEASURED)).addMap(node("c", "b", "Sign them", "", MEASURED))
        .setChartTitle("Open notes by person").setAction("Open the notes").setTarget("clinical");
    work.getNotesList().stream().limit(8).forEach(n -> f.addChart(slice(n.getKey(), n.getKey(), n.getValue(), 0)));
    return List.of(Map.entry("NOTES", f.build()));
  }

  private List<Map.Entry<String, Finding>> deposits(double limit) {
    var off = peers.billing.listDeposits(Find.newBuilder().setStatus("OFF").build());
    if (off.getOpen() < limit) return List.of();
    var f = start("DEPOSITS", "billing", "OBSERVED").setCents(off.getOpenCents()).setImpact(Text.usd(off.getOpenCents()))
        .setTitle(Text.plural(off.getOpen(), "deposit does", "deposits do") + " not match the claims in " + (off.getOpen() == 1 ? "it" : "them"))
        .setSummary("Together they are off by " + Text.usd(off.getOpenCents()) + ". Someone has to find out why, or ask the payer.")
        .addSure(sure("The amounts differ", MEASURED, 1)).addMap(node("a", "", "Deposits", String.valueOf(off.getOpen()), MEASURED)).addMap(node("b", "a", "Difference", Text.usd(off.getOpenCents()), MEASURED)).addMap(node("c", "b", "Settle each one", "", MEASURED))
        .setAction("Open the deposits").setTarget("billing/payments");
    off.getRowsList().stream().filter(d -> d.getStatus().equals("OFF")).forEach(d -> f.addFacts(fact(d.getReference(), Text.usd(d.getCents() - d.getExpected()), Prices.payer(d.getPayer()).name() + ", " + Text.day(LocalDate.parse(d.getDay())), "billing/payments")));
    return List.of(Map.entry("DEPOSITS", f.build()));
  }

  private List<Map.Entry<String, Finding>> licences(double limit) {
    var soon = peers.schedule.listStaff(Find.getDefaultInstance()).getRowsList().stream().filter(s -> s.getActive() && !s.getLicenceUntil().isEmpty() && LocalDate.parse(s.getLicenceUntil()).isBefore(Clock.today().plusDays((long) limit)))
        .sorted(java.util.Comparator.comparing(app.suture.proto.StaffMember::getLicenceUntil)).toList();
    if (soon.isEmpty()) return List.of();
    var f = start("LICENCES", "workforce", "OBSERVED").setTitle(Text.plural(soon.size(), "licence runs", "licences run") + " out in the next " + (int) limit + " days")
        .setSummary("The first is the one of " + soon.getFirst().getName() + ", on " + Text.day(LocalDate.parse(soon.getFirst().getLicenceUntil())) + ". After that day no visit can be booked safely.").setImpact(Text.plural(soon.size(), "person", "people"))
        .addSure(sure("The dates in the staff files", MEASURED, 1)).addMap(node("a", "", "Licences", String.valueOf(soon.size()), MEASURED)).addMap(node("b", "a", "First day without", Text.day(LocalDate.parse(soon.getFirst().getLicenceUntil())), MEASURED))
        .setAction("Open the staff file").setTarget("workforce/" + soon.getFirst().getId()).setUnproven("Suture does not know if a renewal is already on its way.");
    soon.forEach(s -> f.addFacts(fact(s.getName(), Text.day(LocalDate.parse(s.getLicenceUntil())), s.getTitle(), "workforce/" + s.getId())));
    return List.of(Map.entry("LICENCES", f.build()));
  }

  private static final String ROW = "SELECT id, status, body, found_at, decided_by, decided_at, note FROM finding ";

  private static Finding row(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
    var f = Json.read(rs.getString("body"), Finding.getDefaultInstance()).toBuilder().setId(rs.getString("id")).setStatus(rs.getString("status")).setFoundAt(rs.getTimestamp("found_at").toInstant().toString())
        .setDecidedBy(rs.getString("decided_by")).setNote(rs.getString("note"));
    if (rs.getTimestamp("decided_at") != null) f.setDecidedAt(rs.getTimestamp("decided_at").toInstant().toString());
    return f.build();
  }

  /** People only see findings about parts of the app they may open. */
  private static boolean mayRead(Finding f) {
    return Access.can(Caller.now().role(), Access.Area.valueOf(f.getArea().toUpperCase()), Access.Level.VIEW);
  }

  app.suture.proto.Findings list() {
    var out = app.suture.proto.Findings.newBuilder()
        .addAllOpen(db.rows(ROW + "WHERE status = 'OPEN'", with(), Findings::row).stream().filter(Findings::mayRead).sorted(java.util.Comparator.comparingLong(Finding::getCents).reversed().thenComparing(Finding::getFoundAt)).toList())
        .addAllDecided(db.rows(ROW + "WHERE status <> 'OPEN' ORDER BY decided_at DESC LIMIT 60", with(), Findings::row).stream().filter(Findings::mayRead).toList());
    db.rows("SELECT at, claims, bookings FROM look", with(), (rs, n) -> out.setLookedAt(rs.getTimestamp(1).toInstant().toString()).setClaims(rs.getInt(2)).setBookings(rs.getInt(3)));
    return out.build();
  }

  Finding show(String id) {
    var f = db.rows(ROW + "WHERE id = :id", with("id", Problem.id(id, "finding")), Findings::row).stream().findFirst().orElseThrow(() -> Problem.gone("finding"));
    if (!mayRead(f)) throw Problem.notAllowed();
    return f;
  }

  /** A person says yes or no. Yes does exactly what the button said. */
  Finding decide(FindingDecision q) {
    var f = show(q.getId());
    if (!f.getStatus().equals("OPEN")) throw Problem.clash("Someone already decided about this.");
    if (!Access.can(Caller.now().role(), Access.Area.valueOf(f.getArea().toUpperCase()), Access.Level.EDIT)) throw Problem.notAllowed();
    // Taken first, so two people can't both do it.
    var values = with("id", UUID.fromString(q.getId()), "status", q.getYes() ? "DONE" : "DISMISSED", "by", Caller.now().name(), "note", Problem.most(q.getNote(), 300, "note"));
    if (db.run("UPDATE finding SET status = :status, decided_by = :by, decided_at = now(), note = :note WHERE id = :id AND status = 'OPEN'", values) == 0) throw Problem.clash("Someone already decided about this.");
    if (q.getYes()) {
      try {
        carryOut(f);
      } catch (RuntimeException e) {
        db.run("UPDATE finding SET status = 'OPEN', decided_by = '', decided_at = NULL WHERE id = :id", values);
        throw e;
      }
    }
    tx.executeWithoutResult(s -> outbox.log((q.getYes() ? "Approved: " : "Dismissed: ") + f.getTitle(), "intelligence"));
    return show(q.getId());
  }

  private void carryOut(Finding f) {
    var parts = f.getTarget().split(":");
    switch (parts[0]) {
      case "SEND_CLAIMS" -> peers.billing.sendClaims(Ids.newBuilder().addAllIds(forgotten().stream().map(app.suture.proto.Claim::getId).toList()).build());
      case "FILL_DAY" -> peers.schedule.fillDay(FillRequest.newBuilder().setClinicId(parts[1]).setDay(parts[2]).setApply(true).build());
      default -> throw Problem.clash("Open the page to do this.");
    }
  }

  Rules listRules() {
    var out = Rules.newBuilder();
    RULES.forEach((kind, r) -> out.addRules(rule(kind)));
    return out.build();
  }

  private Rule rule(String kind) {
    var r = RULES.get(kind);
    return db.rows("SELECT active, limit_value, (SELECT count(*) FROM finding WHERE kind = :kind) FROM rule WHERE kind = :kind", with("kind", kind), (rs, n) ->
        Rule.newBuilder().setKind(kind).setActive(rs.getBoolean(1)).setLimit(rs.getDouble(2)).setFound(rs.getInt(3)).setUnit(r.unit()).setName(r.name()).setAbout(r.about()).build()).getFirst();
  }

  @Transactional
  public Rule save(Rule q) {
    if (!RULES.containsKey(q.getKind())) throw Problem.gone("rule");
    if (q.getLimit() < 1 || q.getLimit() > 1000) throw Problem.wrong("Enter a number between 1 and 1000.", "limit");
    db.run("UPDATE rule SET active = :active, limit_value = :limit WHERE kind = :kind", with("kind", q.getKind(), "active", q.getActive(), "limit", q.getLimit()));
    outbox.log("Changed the rule “" + RULES.get(q.getKind()).name() + "”", "intelligence/rules");
    return rule(q.getKind());
  }
}
