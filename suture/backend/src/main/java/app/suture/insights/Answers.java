package app.suture.insights;

import static app.suture.common.Db.with;
import static app.suture.insights.Facts.chart;
import static app.suture.insights.Facts.fact;
import static app.suture.insights.Facts.nameOf;
import static app.suture.insights.Facts.slice;
import static app.suture.insights.Facts.sure;

import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Peers;
import app.suture.common.Problem;
import app.suture.core.Access;
import app.suture.core.Access.Area;
import app.suture.core.Access.Level;
import app.suture.core.Clock;
import app.suture.core.Prices;
import app.suture.core.Text;
import app.suture.proto.Answer;
import app.suture.proto.Asked;
import app.suture.proto.Clinic;
import app.suture.proto.Find;
import app.suture.proto.NextStep;
import app.suture.proto.Question;
import app.suture.proto.Questions;
import app.suture.proto.Slice;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.function.BiFunction;
import org.springframework.stereotype.Component;

/**
 * Answers questions by looking for key words and reading the live numbers. There is no language model in here, so an
 * answer is either right or missing. What it does not understand, it says.
 */
@Component
class Answers {
  private static final List<String> IDEAS = List.of("Why did Eastgate collect less last month?", "Which payer pays slowest?", "On which day do patients miss their visit?", "How many patients are overdue for a follow-up?", "Who is running late today?", "When do patients wait longest?", "Who works tomorrow?", "How much money is still open?");

  /** A question this class knows, the words that lead to it and the right it needs. */
  private record Topic(Area area, String words, BiFunction<Ask, Answer.Builder, Answer.Builder> say) {}

  record Ask(String text, Clinic clinic, YearMonth month, List<Clinic> clinics) {
    String id() {
      return clinic == null ? "" : clinic.getId();
    }

    String place() {
      return clinic == null ? "The group" : clinic.getName();
    }
  }

  private final Db db;
  private final Facts facts;
  private final Peers peers;
  private final List<Topic> topics;

  Answers(Db db, Facts facts) {
    this.db = db;
    this.facts = facts;
    this.peers = facts.peers;
    this.topics = List.of(
        new Topic(Area.BILLING, "(slow|fast|long).*pay|pay.*(slow|fast|long)|payer.*(slow|days)", this::slowPayers),
        new Topic(Area.BILLING, "only|what kind|which kind|imaging|scan", this::kinds),
        new Topic(Area.BILLING, "why|collect|revenue|less|more money|earn", this::compare),
        new Topic(Area.BILLING, "open|unpaid|owe|outstanding|denied|denial|refus", this::open),
        new Topic(Area.SCHEDULE, "miss|no.?show|not come|don.?t come", this::noShows),
        new Topic(Area.PATIENTS, "overdue|follow.?up|check.?up", this::overdue),
        new Topic(Area.SCHEDULE, "late|behind", this::late),
        new Topic(Area.SCHEDULE, "wait|queue|busy|busiest", this::waits),
        new Topic(Area.WORKFORCE, "who (works|is working|can cover|is on)|cover|shift|on duty", this::whoWorks),
        new Topic(Area.SCHEDULE, "how many (visit|patient|booking|appointment)|today", this::today));
  }

  private static boolean has(String text, String words) {
    return java.util.regex.Pattern.compile(words).matcher(text).find();
  }

  Answer ask(Question q) {
    var text = Problem.need(q.getText(), 300, "a question", "text");
    var low = text.toLowerCase(Locale.ROOT);
    var clinics = facts.clinics();
    var before = q.getAfter().isEmpty() ? null : show(q.getAfter());
    var said = before == null ? low : low + " " + before.getQuestion().toLowerCase(Locale.ROOT);
    var clinic = clinics.stream().filter(c -> low.contains(c.getName().toLowerCase(Locale.ROOT))).findFirst().or(() -> clinics.stream().filter(c -> said.contains(c.getName().toLowerCase(Locale.ROOT))).findFirst()).orElse(null);
    var ask = new Ask(low, clinic, month(said), clinics);
    var id = UUID.randomUUID();
    var out = Answer.newBuilder().setId(id.toString()).setQuestion(text).setAskedAt(java.time.Instant.now().toString()).setAnswerTo(q.getAfter());
    // "And at Harbor?" has no subject of its own, so it keeps the one of the question before.
    var topic = topics.stream().filter(t -> has(low, t.words())).findFirst().or(() -> topics.stream().filter(t -> has(said, t.words())).findFirst()).orElse(null);
    if (topic == null) {
      out.setHeadline("I can't answer this one yet").setText("I look for key words and read the live numbers. Try one of the questions below, or name a clinic, a payer or a month.");
    } else if (!Access.can(Caller.now().role(), topic.area(), Level.VIEW)) {
      out.setHeadline("Your role can't see these numbers").setText("This is about a part of Suture you don't have access to. Ask the practice owner if you need it.");
    } else {
      topic.say().apply(ask, out);
    }
    if (out.getIdeasCount() == 0) out.addAllIdeas(ideas().stream().filter(i -> !i.equalsIgnoreCase(text)).limit(3).toList());
    var answer = out.build();
    db.run("INSERT INTO answer (id, person_id, question, body) VALUES (:id, :person, :question, :body)", with("id", id, "person", Caller.now().id(), "question", text, "body", Json.write(answer)));
    return answer;
  }

  private static YearMonth month(String text) {
    var now = YearMonth.from(Clock.today());
    if (text.contains("this month")) return now;
    for (int i = 0; i < 12; i++) {
      var m = now.minusMonths(i);
      if (has(text, "\\b" + m.getMonth().getDisplayName(TextStyle.FULL, Locale.US).toLowerCase(Locale.ROOT) + "\\b")) return m;
    }
    return Facts.lastMonth();
  }

  private static List<String> ideas() {
    var role = Caller.now().role();
    var areas = List.of(Area.BILLING, Area.BILLING, Area.SCHEDULE, Area.PATIENTS, Area.SCHEDULE, Area.SCHEDULE, Area.WORKFORCE, Area.BILLING);
    return java.util.stream.IntStream.range(0, IDEAS.size()).filter(i -> Access.can(role, areas.get(i), Level.VIEW)).mapToObj(IDEAS::get).toList();
  }

  private static NextStep step(String title, String note, String label, String target) {
    return NextStep.newBuilder().setTitle(title).setNote(note).setLabel(label).setTarget(target).build();
  }

  private Answer.Builder compare(Ask q, Answer.Builder out) {
    var c = peers.billing.compare(Facts.month(q.month(), q.id()));
    long change = c.getNow() - c.getBefore();
    var steps = c.getStepsList();
    var worst = steps.stream().filter(s -> s.getKind().isEmpty()).min(Comparator.comparingLong(app.suture.proto.Step::getCents)).orElseThrow();
    var best = steps.stream().filter(s -> s.getKind().isEmpty()).max(Comparator.comparingLong(app.suture.proto.Step::getCents)).orElseThrow();
    out.setHeadline(change < 0 && worst.getCents() < 0 ? worst.getLabel() + " took away " + Text.usdShort(-worst.getCents()) : change >= 0 && best.getCents() > 0 ? best.getLabel() + " brought " + Text.usdShort(best.getCents()) : "Both months are about the same")
        .setText(q.place() + " collected " + Text.usdShort(c.getNow()) + " for visits in " + c.getNowLabel() + ", " + (change < 0 ? "down " : "up ") + Text.usdShort(Math.abs(change)) + " from " + c.getBeforeLabel() + "."
            + (c.getCause().isEmpty() ? "" : " The largest new reason is " + Prices.payer(c.getCausePayer()).name() + ": " + Text.plural(c.getCauseClaims(), "claim") + " with “" + Prices.DENIALS.get(c.getCause()).toLowerCase(Locale.ROOT) + "”, worth " + Text.usdShort(c.getCauseCents()) + "."));
    var fall = chart("WATERFALL", "What changed since " + c.getBeforeLabel(), "Paid so far, by month of the visit", "usd");
    steps.forEach(s -> fall.addSlices(slice(s.getKind(), s.getLabel(), s.getCents(), 0)));
    var dots = chart("DOTS", "Refused claims each week, one dot each", "", "claims");
    c.getDenialsList().forEach(d -> dots.addSlices(slice(d.getKey(), Text.day(LocalDate.parse(d.getKey())), d.getValue(), d.getKey().compareTo(q.month().atDay(1).toString()) >= 0 ? 1 : 0)));
    out.addCharts(fall).addCharts(dots).addSure(sure("The amounts come from the claims", "MEASURED", 1));
    if (!c.getCause().isEmpty()) {
      out.addSure(sure("The payer changed what it asks for", "LIKELY", .65)).addSure(sure("Someone skipped a step", "UNPROVEN", .3)).setUnproven("Nobody records why a number is missing, so I can't confirm the last one.");
      var ready = peers.billing.getAppeals(Find.newBuilder().setClinicId(q.id()).build());
      if (ready.getReadyCount() > 0) out.addSteps(step("Appeal " + Text.plural(ready.getReadyCount(), "refused claim"), "Worth " + Text.usdShort(ready.getReadyCents()) + ". The first deadline is " + Text.day(LocalDate.parse(ready.getReady(0).getAppealBy())), "Review appeals", "billing/appeals" + (q.id().isEmpty() ? "" : "?clinic=" + q.id())));
      out.addIdeas("Is it only imaging?");
    }
    if (c.getNowLabel().equals(Facts.monthName(YearMonth.from(Clock.today()))) || q.month().equals(Facts.lastMonth())) out.addSteps(step("Some claims are still with the payers", "The number for " + c.getNowLabel() + " can still grow", "See them", "billing/claims?status=SENT"));
    q.clinics().stream().filter(x -> !x.getId().equals(q.id())).limit(2).forEach(x -> out.addIdeas("Why did " + x.getName() + " change in " + c.getNowLabel() + "?"));
    return out.addCompared(fact("This month", c.getNowLabel())).addCompared(fact("Against", c.getBeforeLabel())).addCompared(fact("Clinic", q.clinic() == null ? "All" : q.clinic().getName())).addCompared(fact("Money counted", "Paid claims"))
        .addSources(fact(Text.plural(c.getClaimsLooked(), "claim"), "Both months", "", "billing/claims"));
  }

  private Answer.Builder kinds(Ask q, Answer.Builder out) {
    var c = peers.billing.compare(Facts.month(q.month(), q.id()));
    if (c.getCause().isEmpty()) return out.setHeadline("No reason stands out").setText("In " + c.getNowLabel() + " no single reason for a refusal grew much.");
    double all = c.getKindsList().stream().mapToDouble(Slice::getValue).sum();
    var top = c.getKinds(0);
    var name = top.getKey().toLowerCase(Locale.ROOT).replace('_', ' ');
    var dots = chart("ROW", "Claims refused by " + Prices.payer(c.getCausePayer()).name() + ", by kind of visit", "", "claims");
    c.getKindsList().forEach(k -> dots.addSlices(slice(k.getKey(), k.getKey().toLowerCase(Locale.ROOT).replace('_', ' '), k.getValue(), 0)));
    return out.setHeadline(top.getValue() == all ? "Yes, only " + name : top.getValue() > all * .7 ? "Mostly " + name : "No, more than one kind").setText((int) top.getValue() + " of the " + (int) all + " claims are " + name + ".").addCharts(dots)
        .addSure(sure("Counted from the claims", "MEASURED", 1)).addCompared(fact("Month", c.getNowLabel())).addSources(fact(Text.plural((long) all, "claim"), Prices.payer(c.getCausePayer()).name(), "", "billing/claims?status=DENIED&payer=" + c.getCausePayer()));
  }

  private Answer.Builder slowPayers(Ask q, Answer.Builder out) {
    var rows = peers.billing.getRevenue(Facts.month(q.month(), q.id())).getAgingList().stream().filter(a -> a.getDays() > 0 && !a.getPayer().equals("SELF")).sorted(Comparator.comparingDouble(app.suture.proto.Aging::getDays).reversed()).toList();
    if (rows.isEmpty()) return out.setHeadline("No payments yet").setText("Nothing was paid in the last four months.");
    var bars = chart("BARS", "Days from sending a claim to the money", "The last four months", "days");
    rows.forEach(a -> bars.addSlices(slice(a.getPayer(), Prices.payer(a.getPayer()).name(), Math.round(a.getDays() * 10) / 10.0, 0)));
    var slow = rows.getFirst();
    return out.setHeadline(Prices.payer(slow.getPayer()).name() + " takes " + Math.round(slow.getDays()) + " days").setText("The fastest is " + Prices.payer(rows.getLast().getPayer()).name() + " with " + Math.round(rows.getLast().getDays()) + " days. " + Text.usdShort(slow.getOlder()) + " of the slowest one is older than 30 days.")
        .addCharts(bars).addSure(sure("Counted from the paid claims", "MEASURED", 1)).addCompared(fact("Period", "Last 120 days")).addSources(fact("Paid claims", "All payers", "", "billing/revenue"));
  }

  private Answer.Builder open(Ask q, Answer.Builder out) {
    var m = peers.billing.getMonth(Facts.month(q.month(), q.id()));
    long denied = m.getCellsList().stream().mapToLong(app.suture.proto.Cell::getDenied).sum();
    long waiting = m.getCellsList().stream().mapToLong(app.suture.proto.Cell::getWaiting).sum();
    long draft = m.getCellsList().stream().mapToLong(app.suture.proto.Cell::getDraft).sum();
    var bars = chart("BARS", "Where the open money of " + Facts.monthName(q.month()) + " is", "", "usd").addSlices(slice("denied", "Refused", denied, 0)).addSlices(slice("waiting", "With the payer", waiting, 0)).addSlices(slice("draft", "Not sent yet", draft, 0));
    return out.setHeadline(Text.usdShort(denied + waiting + draft) + " of " + Facts.monthName(q.month()) + " is still open").setText(q.place() + " has " + Text.usdShort(denied) + " refused, " + Text.usdShort(waiting) + " with the payers and " + Text.usdShort(draft) + " not sent yet.").addCharts(bars)
        .addSure(sure("Added up from the claims", "MEASURED", 1)).addSteps(step("Work through the refused claims", Text.plural(m.getOpenDenials(), "claim") + " can still be appealed or corrected", "Open them", "billing/claims?status=DENIED")).addCompared(fact("Month of the visit", Facts.monthName(q.month()))).addSources(fact(Text.plural(m.getFlow().getClaims(), "claim"), Facts.monthName(q.month()), "", "billing/claims"));
  }

  private Answer.Builder noShows(Ask q, Answer.Builder out) {
    var days = peers.schedule.getPulse(Find.newBuilder().setClinicId(q.id()).build()).getNoShowDaysList();
    if (days.isEmpty()) return out.setHeadline("No visits yet").setText("There is nothing to count in the last half year.");
    var bars = chart("BARS", "Patients who did not come, by weekday", "The last 180 days", "percent");
    days.forEach(d -> bars.addSlices(slice(d.getKey(), Facts.weekday(Integer.parseInt(d.getKey())), Math.round(d.getValue() * 1000) / 10.0, 0)));
    var worst = days.stream().max(Comparator.comparingDouble(Slice::getValue)).orElseThrow();
    var best = days.stream().min(Comparator.comparingDouble(Slice::getValue)).orElseThrow();
    return out.setHeadline(Facts.weekday(Integer.parseInt(worst.getKey())) + ", with " + Text.percent(worst.getValue()) + " missed").setText("The best day is " + Facts.weekday(Integer.parseInt(best.getKey())) + " with " + Text.percent(best.getValue()) + ". Cancelled visits don't count.").addCharts(bars)
        .addSure(sure("Counted from the calendar", "MEASURED", 1)).addSure(sure("A call the day before would help", "UNPROVEN", .4)).setUnproven("Nobody has tried reminders here yet, so there is nothing to compare with.").addCompared(fact("Period", "Last 180 days")).addCompared(fact("Clinic", q.clinic() == null ? "All" : q.clinic().getName()))
        .addSources(fact(Text.plural(Math.round(days.stream().mapToDouble(Slice::getOther).sum()), "visit"), "The calendar", "", "appointments"));
  }

  private Answer.Builder overdue(Ask q, Answer.Builder out) {
    var list = peers.care.listPatients(Find.newBuilder().setStatus("OVERDUE").setClinicId(q.id()).build());
    var bars = chart("BARS", "How long they have been overdue", "In months", "patients");
    list.getWaitingList().forEach(w -> bars.addSlices(slice(w.getKey(), w.getKey().equals("11") ? "11+" : w.getKey(), w.getValue(), 0)));
    return out.setHeadline(Text.plural(list.getTotal(), "patient is", "patients are") + " overdue").setText("Their follow-up day has passed and no visit is booked. The list starts with those who have waited longest.").addCharts(bars)
        .addSure(sure("Counted from the patient files", "MEASURED", 1)).addSteps(step("Call the ones who have waited longest", "The list is sorted by the day they should have come", "Open the list", "patients?state=OVERDUE" + (q.id().isEmpty() ? "" : "&clinic=" + q.id()))).addSources(fact(Text.plural(list.getTotal(), "patient"), q.place(), "", "patients?state=OVERDUE"));
  }

  private Answer.Builder late(Ask q, Answer.Builder out) {
    var pulse = peers.schedule.getPulse(Find.newBuilder().setClinicId(q.id()).build());
    if (pulse.getLateCount() == 0) return out.setHeadline("Nobody is more than 15 minutes behind").setText(pulse.getSeenToday() + " of " + pulse.getBookedToday() + " visits are finished today. Patients waited " + Math.round(pulse.getWaitToday()) + " minutes on average.").addSources(fact("Today's calendar", q.place(), "", "appointments"));
    var bars = chart("BARS", "Minutes behind, right now", "", "minutes");
    pulse.getLateList().forEach(l -> bars.addSlices(slice(l.getId(), l.getName(), l.getLate(), 0)));
    var worst = pulse.getLateList().stream().max(Comparator.comparingInt(app.suture.proto.StaffDay::getLate)).orElseThrow();
    return out.setHeadline(worst.getName() + " is " + worst.getLate() + " minutes behind").setText("Measured by the patient who has waited longest in " + nameOf(q.clinics(), worst.getClinicId()) + ".").addCharts(bars).addSure(sure("Read from the calendar just now", "MEASURED", 1))
        .addSteps(step("Look at the day", "Move a visit or tell the patients", "Open the calendar", "appointments?clinic=" + worst.getClinicId())).addSources(fact("Today's calendar", q.place(), "", "appointments"));
  }

  private Answer.Builder waits(Ask q, Answer.Builder out) {
    var heat = peers.schedule.getPulse(Find.newBuilder().setClinicId(q.id()).build()).getHeatList();
    if (heat.isEmpty()) return out.setHeadline("No visits yet").setText("There is nothing to measure in the last 30 days.");
    var bars = chart("BARS", "Average wait by hour of the day", "The last 30 days", "minutes");
    var hours = new java.util.TreeMap<Integer, double[]>();
    heat.forEach(h -> {
      var x = hours.computeIfAbsent(h.getHour(), k -> new double[2]);
      x[0] += h.getWait() * h.getVisits();
      x[1] += h.getVisits();
    });
    hours.forEach((h, x) -> bars.addSlices(slice(String.valueOf(h), h + ":00", Math.round(x[0] / x[1] * 10) / 10.0, x[1])));
    var worst = hours.entrySet().stream().max(Comparator.comparingDouble(e -> e.getValue()[0] / e.getValue()[1])).orElseThrow();
    return out.setHeadline("Between " + worst.getKey() + ":00 and " + (worst.getKey() + 1) + ":00").setText("Patients then wait " + Math.round(worst.getValue()[0] / worst.getValue()[1]) + " minutes on average, from checking in to going to a room.").addCharts(bars).addSure(sure("Measured at check-in and at the room", "MEASURED", 1))
        .addCompared(fact("Period", "Last 30 days")).addSources(fact(Text.plural(Math.round(hours.values().stream().mapToDouble(x -> x[1]).sum()), "visit"), q.place(), "", "reports"));
  }

  private Answer.Builder whoWorks(Ask q, Answer.Builder out) {
    var day = Clock.today();
    if (q.text().contains("tomorrow")) day = day.plusDays(1);
    for (int i = 1; i <= 7; i++) if (q.text().contains(Facts.weekday(i).toLowerCase(Locale.ROOT))) day = Clock.today().plusDays(Math.floorMod(i - Clock.today().getDayOfWeek().getValue(), 7));
    var staff = peers.schedule.getCalendar(Find.newBuilder().setFrom(day.toString()).setClinicId(q.id()).build()).getStaffList().stream().filter(s -> !s.getOff()).toList();
    var bars = chart("BARS", "Visits booked with each of them", "", "visits");
    staff.forEach(s -> bars.addSlices(slice(s.getId(), s.getName(), s.getBooked(), 0)));
    return out.setHeadline(Text.plural(staff.size(), "provider works", "providers work") + " on " + Text.weekday(day)).setText(staff.isEmpty() ? "Nobody has a shift on this day." : "The one with the most room is " + staff.stream().min(Comparator.comparingInt(app.suture.proto.StaffDay::getBooked)).orElseThrow().getName() + ".").addCharts(bars)
        .addSure(sure("Read from the shifts", "MEASURED", 1)).addSteps(step("Change a shift", "Open the week in the shift plan", "Open the plan", "workforce/shifts?week=" + day)).addSources(fact("Shifts of " + Text.day(day), q.place(), "", "workforce/shifts?week=" + day));
  }

  private Answer.Builder today(Ask q, Answer.Builder out) {
    var pulse = peers.schedule.getPulse(Find.newBuilder().setClinicId(q.id()).build());
    var bars = chart("BARS", "Visits of the last 30 days, by clinic", "", "visits");
    pulse.getClinicsList().forEach(c -> bars.addSlices(slice(c.getClinicId(), nameOf(q.clinics(), c.getClinicId()), c.getSeen(), 0)));
    return out.setHeadline(Text.plural(pulse.getBookedToday(), "visit") + " today").setText(pulse.getSeenToday() + " of them are finished. Patients waited " + Math.round(pulse.getWaitToday()) + " minutes on average.").addCharts(bars).addSure(sure("Read from the calendar just now", "MEASURED", 1)).addSources(fact("Today's calendar", q.place(), "", "appointments"));
  }

  Questions list() {
    return Questions.newBuilder().addAllIdeas(ideas()).addAllRows(db.list(Asked.getDefaultInstance(), "SELECT id, question, asked_at FROM answer WHERE person_id = :person ORDER BY asked_at DESC LIMIT 30", with("person", Caller.now().id()))).build();
  }

  /** Everybody only sees their own questions. */
  Answer show(String id) {
    return db.rows("SELECT body FROM answer WHERE id = :id AND person_id = :person", with("id", Problem.id(id, "answer"), "person", Caller.now().id()), (rs, n) -> Json.read(rs.getString(1), Answer.getDefaultInstance())).stream().findFirst().orElseThrow(() -> Problem.gone("answer"));
  }
}
