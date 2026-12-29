package app.suture.insights;

import static app.suture.common.Db.with;
import static app.suture.insights.Facts.chart;
import static app.suture.insights.Facts.fact;
import static app.suture.insights.Facts.nameOf;
import static app.suture.insights.Facts.slice;

import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Outbox;
import app.suture.common.Peers;
import app.suture.common.Problem;
import app.suture.core.Clock;
import app.suture.core.Prices;
import app.suture.core.Text;
import app.suture.proto.Cell;
import app.suture.proto.Clinic;
import app.suture.proto.Report;
import app.suture.proto.ReportPart;
import app.suture.proto.ReportRequest;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import java.util.function.ToLongFunction;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Writes a month down in words and charts. It is a draft until a person approves it. */
@Component
class Reports {
  private static final String ROW = "SELECT id, kind, title, month, clinic_id, body, status, written_at, written_by, approved_by, approved_at FROM report ";
  private final Db db;
  private final Facts facts;
  private final Peers peers;
  private final Outbox outbox;

  Reports(Db db, Facts facts, Outbox outbox) {
    this.db = db;
    this.facts = facts;
    this.peers = facts.peers;
    this.outbox = outbox;
  }

  private static Report row(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
    var r = Json.read(rs.getString("body"), Report.getDefaultInstance()).toBuilder().setId(rs.getString("id")).setKind(rs.getString("kind")).setTitle(rs.getString("title")).setMonth(rs.getString("month")).setClinicId(rs.getString("clinic_id"))
        .setStatus(rs.getString("status")).setWrittenAt(rs.getTimestamp("written_at").toInstant().toString()).setWrittenBy(rs.getString("written_by")).setApprovedBy(rs.getString("approved_by"));
    if (rs.getTimestamp("approved_at") != null) r.setApprovedAt(rs.getTimestamp("approved_at").toInstant().toString());
    return r.build();
  }

  List<Report> list() {
    return db.rows(ROW + "ORDER BY written_at DESC LIMIT 60", with(), Reports::row).stream().map(r -> r.toBuilder().clearParts().build()).toList();
  }

  Report show(String id) {
    return db.rows(ROW + "WHERE id = :id", with("id", Problem.id(id, "report")), Reports::row).stream().findFirst().orElseThrow(() -> Problem.gone("report"));
  }

  Report write(ReportRequest q) {
    YearMonth m;
    try {
      m = YearMonth.parse(q.getMonth());
    } catch (java.time.DateTimeException e) {
      throw Problem.wrong("Pick a month.", "month");
    }
    if (m.isAfter(YearMonth.from(Clock.today()))) throw Problem.wrong("This month has not started yet.", "month");
    var clinics = facts.clinics();
    if (!q.getClinicId().isEmpty() && clinics.stream().noneMatch(c -> c.getId().equals(q.getClinicId()))) throw Problem.gone("clinic");
    var place = nameOf(clinics, q.getClinicId());
    var name = Facts.monthName(m) + " " + m.getYear();
    var out = Report.newBuilder();
    var title = switch (q.getKind()) {
      case "MONEY" -> "Money report, " + name;
      case "VISITS" -> "Visits report, " + name;
      case "MONTH" -> "The month in one page, " + name;
      default -> throw Problem.wrong("Pick a kind of report.", "kind");
    };
    if (!q.getKind().equals("VISITS")) money(out, m, q.getClinicId(), place, clinics);
    if (!q.getKind().equals("MONEY")) visits(out, m, q.getClinicId(), clinics);
    var id = UUID.randomUUID();
    db.run("INSERT INTO report (id, kind, title, month, clinic_id, body, written_by) VALUES (:id, :kind, :title, :month, :clinic, :body, :by)",
        with("id", id, "kind", q.getKind(), "title", title + (q.getClinicId().isEmpty() ? "" : ", " + place), "month", m.toString(), "clinic", q.getClinicId(), "body", Json.write(out.build()), "by", Caller.now().name()));
    return show(id.toString());
  }

  private static long sum(List<Cell> cells, ToLongFunction<Cell> of) {
    return cells.stream().mapToLong(of).sum();
  }

  private void money(Report.Builder out, YearMonth m, String clinic, String place, List<Clinic> clinics) {
    var month = peers.billing.getMonth(Facts.month(m, clinic));
    var cells = month.getCellsList();
    long allowed = sum(cells, Cell::getAllowed);
    long paid = sum(cells, Cell::getPaid);
    long denied = sum(cells, Cell::getDenied);
    double rate = allowed == 0 ? 0 : (double) paid / allowed;
    out.setSummary(place + ": " + Text.usdShort(paid) + " of " + Text.usdShort(allowed) + " is collected, " + Text.percent(rate) + ". " + Text.usdShort(denied) + " is refused.");
    var byPayer = chart("BARS", "Collected by payer", "", "usd");
    month.getPayersList().forEach(p -> byPayer.addSlices(slice(p.getCode(), p.getName(), cells.stream().filter(c -> c.getPayer().equals(p.getCode())).mapToLong(Cell::getPaid).sum(), 0)));
    out.addParts(ReportPart.newBuilder().setTitle("What came in").setText("The month before brought " + Text.usdShort(month.getPaidBefore()) + ". Claims that are still with the payer can add " + Text.usdShort(sum(cells, Cell::getWaiting)) + ".")
        .addFacts(fact("Billed", Text.usdShort(allowed))).addFacts(fact("Collected", Text.usdShort(paid))).addFacts(fact("Share", Text.percent(rate))).addFacts(fact("With the payer", Text.usdShort(sum(cells, Cell::getWaiting)))).setChart(byPayer));
    var why = chart("BARS", "Refused money by reason", "", "usd");
    Prices.DENIALS.entrySet().stream().sorted(java.util.Map.Entry.comparingByKey()).forEach(d -> {
      long cents = month.getWhyList().stream().filter(w -> w.getDenial().equals(d.getKey())).mapToLong(app.suture.proto.Why::getCents).sum();
      if (cents > 0) why.addSlices(slice(d.getKey(), d.getValue(), cents, 0));
    });
    var f = month.getFlow();
    var top = month.getWhyCount() == 0 ? "Nothing was refused." : "The largest part is " + Text.usdShort(month.getWhy(0).getCents()) + " from " + Prices.payer(month.getWhy(0).getPayer()).name() + " at " + nameOf(clinics, month.getWhy(0).getClinicId()) + ": " + Prices.DENIALS.get(month.getWhy(0).getDenial()).toLowerCase() + ".";
    out.addParts(ReportPart.newBuilder().setTitle("What was refused").setText(top).addFacts(fact("Refused", Text.plural(f.getDenied(), "claim"))).addFacts(fact("Taken up again", Text.count(f.getReworked()))).addFacts(fact("Won back", Text.usdShort(f.getRecoveredCents()))).addFacts(fact("Not worked yet", Text.count(f.getUntouched()))).setChart(why));
  }

  private void visits(Report.Builder out, YearMonth m, String clinic, List<Clinic> clinics) {
    var flow = peers.schedule.getFlow(Facts.month(m, clinic));
    var pulse = peers.schedule.getPulse(Facts.month(m, clinic));
    double missed = flow.getBooked() == 0 ? 0 : (double) flow.getNoShow() / flow.getBooked();
    var line = Text.plural(flow.getSeen(), "patient was", "patients were") + " seen, " + Text.percent(missed) + " did not come.";
    out.setSummary(out.getSummary().isEmpty() ? line : out.getSummary() + " " + line);
    var byClinic = chart("BARS", "Visits by clinic", "", "visits");
    pulse.getClinicsList().forEach(c -> byClinic.addSlices(slice(c.getClinicId(), nameOf(clinics, c.getClinicId()), c.getSeen(), 0)));
    out.addParts(ReportPart.newBuilder().setTitle("Who came").setText("People booked " + Math.round(flow.getDaysAhead()) + " days ahead on average. " + Text.plural(flow.getSeen() - flow.getFollowUp(), "patient has", "patients have") + " no next visit yet.")
        .addFacts(fact("Booked", Text.count(flow.getBooked()))).addFacts(fact("Seen", Text.count(flow.getSeen()))).addFacts(fact("Did not come", Text.count(flow.getNoShow()))).addFacts(fact("Cancelled", Text.count(flow.getCancelled()))).setChart(byClinic));
    var waits = chart("BARS", "Average wait by clinic", "From check-in to the room", "minutes");
    pulse.getClinicsList().forEach(c -> waits.addSlices(slice(c.getClinicId(), nameOf(clinics, c.getClinicId()), Math.round(c.getWait() * 10) / 10.0, 0)));
    out.addParts(ReportPart.newBuilder().setTitle("How long they waited").setText("The average over all visits was " + Math.round(flow.getWait()) + " minutes. A visit took " + Math.round(flow.getMinutes()) + " minutes.")
        .addFacts(fact("Wait", Math.round(flow.getWait()) + " min")).addFacts(fact("Visit", Math.round(flow.getMinutes()) + " min")).addFacts(fact("Left before being seen", Text.count(flow.getLeftEarly()))).setChart(waits));
  }

  @Transactional
  public Report approve(String id) {
    var r = show(id);
    if (db.run("UPDATE report SET status = 'APPROVED', approved_by = :by, approved_at = now() WHERE id = :id AND status = 'DRAFT'", with("id", UUID.fromString(id), "by", Caller.now().name())) == 0) throw Problem.clash("This report is approved already.");
    outbox.log("Approved “" + r.getTitle() + "”", "reports/" + id);
    return show(id);
  }

  @Transactional
  public void drop(String id) {
    if (db.run("DELETE FROM report WHERE id = :id AND status = 'DRAFT'", with("id", Problem.id(id, "report"))) == 0) throw Problem.clash("Only a draft can be thrown away.");
  }
}
