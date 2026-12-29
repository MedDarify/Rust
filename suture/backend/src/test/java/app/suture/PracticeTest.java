package app.suture;

import static app.suture.Rig.until;
import static org.assertj.core.api.Assertions.assertThat;

import app.suture.core.Clock;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

/** The whole practice, from a booking to the money, through the same door the web app uses. */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class PracticeTest {
  private static Rig rig;
  private static Rig.Person owner;
  private static Rig.Person manager;
  private static Rig.Person doctor;
  private static Rig.Person desk;
  private static Rig.Person biller;

  @BeforeAll
  static void start() {
    rig = Rig.get();
    owner = rig.signIn("owner");
    manager = rig.signIn("manager");
    doctor = rig.signIn("doctor");
    desk = rig.signIn("frontdesk");
    biller = rig.signIn("billing");
  }

  private static List<JsonNode> rows(JsonNode list) {
    return StreamSupport.stream(list.spliterator(), false).toList();
  }

  private static JsonNode first(JsonNode list, String name, String value) {
    return rows(list).stream().filter(r -> r.path(name).asString().equals(value)).findFirst().orElseThrow(() -> new AssertionError("no " + name + " = " + value + " in " + list));
  }

  private static String clinic(String name) {
    return first(owner.get("/clinics").path("clinics"), "name", name).path("id").asString();
  }

  private static void logged(String text) {
    until(() -> owner.get("/admin/activity"), a -> a.toString().contains(text));
  }

  // Sign-in and rights

  @Test
  void nobodyGetsInWithoutSigningIn() {
    var a = rig.anyone();
    a.tryGet("/patients").is(401);
    a.tryGet("/live").is(401);
    assertThat(a.get("/auth/state").path("people").size()).isEqualTo(5);
    assertThat(a.get("/health").path("ok").asBoolean()).isTrue();
    var wrong = a.post("/auth/login", Map.of("email", "owner@suture.test", "password", "not-it")).is(401);
    assertThat(wrong.text("message")).contains("don't belong together");
    a.post("/auth/login", "{").is(400);
    a.post("/auth/setup", Map.of("organization", "Other", "name", "A", "email", "a@b.test", "password", "long enough")).is(409);
  }

  @Test
  void guessingAPasswordStopsAfterAFewTries() {
    for (int i = 0; i < 8; i++) rig.anyone().post("/auth/login", Map.of("email", "guess@suture.test", "password", "x" + i)).is(401);
    rig.anyone().post("/auth/login", Map.of("email", "guess@suture.test", "password", "x")).is(429);
  }

  @Test
  void anotherWebsiteCannotUseTheCookie() {
    var q = owner.ask("/auth/logout").POST(java.net.http.HttpRequest.BodyPublishers.ofString("{}"));
    owner.send(q.copy().header("Origin", "https://evil.test").build()).is(403);
    owner.send(q.copy().header("Sec-Fetch-Site", "cross-site").build()).is(403);
    // A phone in the same network opens the web app by its address. It sends an origin, and the web app says which host it asked for.
    var mine = rig.signIn("frontdesk");
    var phone = mine.ask("/auth/logout").POST(java.net.http.HttpRequest.BodyPublishers.ofString("{}")).header("Origin", "http://192.168.1.20:3400");
    mine.send(phone.copy().header("X-Forwarded-Host", "192.168.1.99:3400").header("X-Forwarded-Proto", "http").build()).is(403);
    mine.send(phone.copy().header("X-Forwarded-Host", "192.168.1.20:3400").header("X-Forwarded-Proto", "http").build()).is(200);
    owner.get("/auth/me");
  }

  @ParameterizedTest
  @CsvSource({
      "frontdesk, /clinical, 403", "frontdesk, /billing/claims, 403", "frontdesk, /patients, 200", "billing, /billing/claims, 200", "billing, /appointments?from=2026-01-01, 403", "billing, /clinical, 403",
      "doctor, /clinical, 200", "doctor, /billing/month, 403", "manager, /workforce/staff, 200", "manager, /admin/people, 403", "manager, /services, 403", "owner, /services, 200", "owner, /nothing-here, 404"})
  void everyRoleSeesItsOwnPart(String who, String path, int status) {
    var person = switch (who) {
      case "frontdesk" -> desk;
      case "billing" -> biller;
      case "doctor" -> doctor;
      case "manager" -> manager;
      default -> owner;
    };
    person.tryGet(path).is(status);
  }

  @Test
  void someoneNewIsInvitedAndLaterClosedOut() {
    owner.post("/admin/invites", Map.of("email", "not an address", "role", "BILLER")).is(422);
    owner.post("/admin/invites", Map.of("email", "billing@suture.test", "role", "BILLER")).is(422);
    var token = owner.post("/admin/invites", Map.of("email", "new@suture.test", "role", "BILLER")).is(200).text("token");
    assertThat(rig.anyone().get("/auth/invite/" + token).path("organization").asString()).isEqualTo("Alder Medical Group");
    rig.anyone().post("/auth/invite/" + token, Map.of("name", "Noor Said", "password", "short")).is(422);
    var noor = rig.new Person(Rig.cookie(rig.anyone().post("/auth/invite/" + token, Map.of("name", "Noor Said", "password", "long enough")).is(200)));
    rig.anyone().tryGet("/auth/invite/" + token).is(404);
    assertThat(noor.get("/auth/me").path("can").path("billing").asString()).isEqualTo("edit");
    noor.post("/auth/password", Map.of("old", "wrong", "password", "another one")).is(422);
    noor.post("/auth/password", Map.of("old", "long enough", "password", "another one")).is(200);
    noor.get("/auth/me");

    var id = first(owner.get("/admin/people").path("people"), "name", "Noor Said").path("id").asString();
    owner.put("/admin/people/" + id, Map.of("role", "CLINICIAN", "active", true)).is(200);
    noor.tryGet("/billing/claims").is(403);
    owner.put("/admin/people/" + id, Map.of("role", "CLINICIAN", "active", false)).is(200);
    noor.tryGet("/auth/me").is(401);
    var me = owner.get("/auth/me").path("user").path("id").asString();
    owner.put("/admin/people/" + me, Map.of("role", "BILLER", "active", true)).is(409);

    owner.post("/admin/invites", Map.of("email", "later@suture.test", "role", "MANAGER")).is(200);
    var open = first(owner.get("/admin/people").path("invites"), "email", "later@suture.test").path("id").asString();
    owner.delete("/admin/invites/" + open).is(200);
    owner.put("/admin/practice", Map.of("name", "Alder Medical Group", "timezone", "UTC", "phone", "+1 555 0100")).is(200);
    logged("Noor Said");
  }

  @Test
  void signingOutEndsTheSession() {
    var someone = rig.signIn("billing");
    someone.post("/auth/logout", Map.of()).is(200);
    someone.tryGet("/auth/me").is(401);
  }

  // Patients

  private static Map<String, Object> newPatient(String name) {
    return new HashMap<>(Map.of("name", name, "born", "1984-03-02", "sex", "Female", "phone", "+1 555 0000", "email", "someone@mail.test", "payer", "ADVANTAGE", "memberNo", "A100", "clinicId", clinic("Eastgate")));
  }

  @Test
  void aPatientFileShowsEachRoleItsPart() {
    var bad = newPatient("Ana Test");
    bad.put("born", "2990-01-01");
    assertThat(desk.post("/patients", bad).is(422).text("field")).isEqualTo("born");
    var id = desk.post("/patients", newPatient("Ana Test")).is(200).text("id");
    biller.post("/patients", newPatient("B")).is(403);
    var changed = newPatient("Ana Tester");
    assertThat(desk.put("/patients/" + id, changed).is(200).text("name")).isEqualTo("Ana Tester");

    doctor.post("/patients/" + id + "/allergies", Map.of("name", "Penicillin", "reaction", "Rash", "year", "2011")).is(200);
    doctor.post("/patients/" + id + "/medicines", Map.of("name", "Metformin", "dose", "500 mg", "how", "Twice a day", "refills", 2, "runsOut", Clock.today().plusDays(5).toString())).is(200);
    desk.post("/patients/" + id + "/allergies", Map.of("name", "X")).is(403);
    doctor.post("/patients/" + id + "/allergies", Map.of("name", "Latex", "year", "2999")).is(422);
    // The server warns about an allergy and wants a second yes.
    var risky = new java.util.HashMap<String, Object>(Map.of("name", "penicillin V", "dose", "250 mg", "how", "Twice a day", "refills", 0, "runsOut", Clock.today().plusDays(9).toString()));
    assertThat(doctor.post("/patients/" + id + "/medicines", risky).is(422).text("field")).isEqualTo("sure");
    risky.put("sure", true);
    doctor.post("/patients/" + id + "/medicines", risky).is(200);
    desk.post("/patients/" + id + "/messages", Map.of("body", "Your papers are ready.")).is(200);
    var file = doctor.get("/patients/" + id);
    assertThat(file.path("allergies").get(0).path("name").asString()).isEqualTo("Penicillin");
    var medicine = file.path("medicines").get(0).path("id").asString();
    doctor.post("/clinical/medicines/" + medicine + "/renew", Map.of("days", 90)).is(200);
    doctor.post("/clinical/medicines/" + medicine + "/stop", Map.of()).is(200);
    doctor.post("/clinical/medicines/" + medicine + "/renew", Map.of("days", 90)).is(409);

    var forDesk = desk.get("/patients/" + id);
    assertThat(forDesk.path("medicines").size()).isZero();
    assertThat(forDesk.path("messages").size()).isEqualTo(1);
    assertThat(desk.get("/patients?q=Ana%20Tester").path("total").asInt()).isEqualTo(1);
    assertThat(desk.get("/search?q=ana%20test").path("hits").get(0).path("kind").asString()).isEqualTo("patient");
    desk.tryGet("/patients/" + id + "/money").is(403);
    desk.tryGet("/patients/not-an-id").is(404);
    logged("Ana Test");
  }

  @ParameterizedTest
  @ValueSource(strings = {"state=NEW", "state=ACTIVE", "state=OVERDUE", "payer=MEDICARE", "page=2", "q=%25", "q=AM-2"})
  void theDirectoryCanBeNarrowed(String query) {
    var all = desk.get("/patients").path("total").asInt();
    assertThat(desk.get("/patients?" + query).path("total").asInt()).isBetween(0, all);
  }

  // From the booking to the money

  @Test
  void aVisitGoesAllTheWayToThePayer() {
    var eastgate = clinic("Eastgate");
    var patient = desk.post("/patients", newPatient("Vera Whole")).is(200).text("id");
    doctor.post("/patients/" + patient + "/medicines", Map.of("name", "Metformin", "dose", "500 mg", "how", "Twice a day", "refills", 1, "runsOut", Clock.today().plusDays(50).toString())).is(200);
    var slot = desk.get("/appointments/slots?day=" + Clock.today() + "&minutes=20&clinic=" + eastgate).path("slots").get(0);
    var booking = Map.of("patientId", patient, "patientName", "Vera Whole", "patientPhone", "", "staffId", slot.path("staffId").asString(), "clinicId", eastgate, "startsAt", slot.path("startsAt").asString(), "minutes", 20, "kind", "FOLLOW_UP", "reason", "Blood sugar", "source", "PHONE");
    var id = desk.post("/appointments", booking).is(200).text("id");
    assertThat(desk.post("/appointments", booking).is(409).text("message")).isNotBlank();
    doctor.post("/clinical/visits/" + id + "/start", Map.of()).is(409);
    desk.post("/appointments/" + id + "/status", Map.of("status", "DONE")).is(409);
    desk.post("/appointments/" + id + "/status", Map.of("status", "ARRIVED")).is(200);
    // Every exam room may be busy at eleven, so one is made free first.
    var free = rows(desk.get("/appointments?from=" + Clock.today() + "&clinic=" + eastgate).path("appointments")).stream().filter(a -> a.path("status").asString().equals("IN_ROOM")).findFirst();
    free.ifPresent(a -> desk.post("/appointments/" + a.path("id").asString() + "/status", Map.of("status", "DONE")).is(200));
    assertThat(desk.post("/appointments/" + id + "/status", Map.of("status", "IN_ROOM")).is(200).text("room")).isNotBlank();

    var visit = doctor.post("/clinical/visits/" + id + "/start", Map.of()).is(200);
    doctor.post("/clinical/visits/" + id + "/sign", Map.of()).is(422);
    var note = new HashMap<String, Object>(Map.of("story", "Feels well.", "findings", "Nothing new.", "assessment", "Stable.", "plan", "Take Metformin 1000 mg twice a day.", "serviceCode", "V-20", "version", visit.body().path("version").asInt()));
    var saved = doctor.put("/clinical/visits/" + id, note).is(200).body();
    assertThat(saved.path("mismatches").get(0).path("written").asString()).isEqualTo("1000 mg");
    assertThat(doctor.post("/clinical/visits/" + id + "/sign", Map.of()).is(422).text("message")).contains("Metformin");
    doctor.put("/clinical/visits/" + id, note).is(409);
    var settled = doctor.post("/clinical/visits/" + id + "/settle", Map.of("medicineId", saved.path("mismatches").get(0).path("medicineId").asString(), "noteIsRight", true)).is(200).body();
    assertThat(settled.path("mismatches").size()).isZero();
    assertThat(settled.path("medicines").get(0).path("dose").asString()).isEqualTo("1000 mg");
    desk.post("/appointments/" + id + "/status", Map.of("status", "DONE")).is(200);
    doctor.post("/clinical/visits/" + id + "/sign", Map.of()).is(200);
    note.put("version", 99);
    doctor.put("/clinical/visits/" + id, note).is(409);

    var claim = until(() -> biller.get("/billing/claims?q=Vera%20Whole"), c -> c.path("total").asInt() == 1).path("rows").get(0);
    assertThat(claim.path("status").asString()).isEqualTo("DRAFT");
    assertThat(claim.path("hasNote").asBoolean()).isTrue();
    var ids = Map.of("ids", List.of(claim.path("id").asString()));
    manager.post("/billing/claims/send", ids).is(403);
    biller.post("/billing/claims/send", Map.of("ids", List.of())).is(422);
    assertThat(biller.post("/billing/claims/send", ids).is(200).body().path("count").asInt()).isEqualTo(1);
    biller.post("/billing/claims/send", ids).is(409);
    var file = biller.get("/billing/claims/" + claim.path("id").asString());
    assertThat(file.path("claim").path("status").asString()).isEqualTo("SENT");
    assertThat(biller.get("/patients/" + patient + "/money").path("claims").size()).isEqualTo(1);
    assertThat(desk.get("/patients/" + patient + "/appointments").path("appointments").size()).isEqualTo(1);
    logged("Vera Whole");
  }

  @Test
  void aVisitCanMoveAndBeCancelled() {
    var harbor = clinic("Harbor");
    var day = Clock.today().plusDays(9);
    var slots = desk.get("/appointments/slots?day=" + day + "&minutes=30&clinic=" + harbor).path("slots");
    var patient = desk.get("/patients").path("rows").get(0);
    var a = desk.post("/appointments", Map.of("patientId", patient.path("id").asString(), "patientName", patient.path("name").asString(), "staffId", slots.get(0).path("staffId").asString(), "clinicId", harbor, "startsAt", slots.get(0).path("startsAt").asString(), "minutes", 30, "kind", "CHECKUP", "source", "ONLINE")).is(200);
    var last = slots.get(slots.size() - 1);
    var move = Map.of("staffId", last.path("staffId").asString(), "startsAt", last.path("startsAt").asString(), "version", a.body().path("version").asInt());
    var path = "/appointments/" + a.text("id");
    assertThat(desk.post(path + "/move", move).is(200).text("startsAt")).isEqualTo(last.path("startsAt").asString());
    desk.post(path + "/move", move).is(409);
    desk.post(path + "/status", Map.of("status", "ARRIVED")).is(409);
    desk.post(path + "/status", Map.of("status", "CANCELLED", "reason", "Is on a trip")).is(200);
    assertThat(desk.get(path).path("note").asString()).isEqualTo("Is on a trip");
    assertThat(desk.get("/appointments/month?from=" + day.withDayOfMonth(1)).path("days").size()).isGreaterThan(27);
    desk.tryGet("/appointments?from=" + day + "&to=" + day.plusDays(90)).is(422);
    desk.tryGet("/appointments?from=tomorrow").is(422);
  }

  @Test
  void theWaitlistFillsAThinDay() {
    var finding = first(manager.get("/intelligence/findings").path("open"), "kind", "THIN_DAY");
    var target = finding.path("target").asString().split(":");
    var ask = Map.of("clinicId", target[1], "day", target[2], "apply", false);
    var plan = desk.post("/appointments/fill", ask).is(200).body();
    assertThat(plan.path("steps").size()).isPositive();
    assertThat(plan.path("booked").asInt()).isZero();
    var before = desk.get("/appointments/waiting?clinic=" + target[1]).path("rows").size();
    var done = manager.post("/intelligence/findings/" + finding.path("id").asString() + "/decide", Map.of("yes", true, "note", "Go")).is(200);
    assertThat(done.text("status")).isEqualTo("DONE");
    assertThat(desk.get("/appointments/waiting?clinic=" + target[1]).path("rows").size()).isEqualTo(before - plan.path("steps").size());
    manager.post("/intelligence/findings/" + finding.path("id").asString() + "/decide", Map.of("yes", false)).is(409);

    var patient = desk.get("/patients").path("rows").get(1);
    var row = desk.post("/appointments/waiting", Map.of("patientId", patient.path("id").asString(), "patientName", patient.path("name").asString(), "clinicId", target[1], "kind", "LAB", "wants", "Mornings")).is(200);
    desk.delete("/appointments/waiting/" + row.text("id")).is(200);
    assertThat(desk.get("/appointments/load").path("days").size()).isPositive();
  }

  // Money

  @Test
  void appealsWaitForAnUndoAndThenLeave() throws Exception {
    var ready = biller.get("/billing/appeals");
    assertThat(ready.path("ready").size()).isGreaterThan(5);
    var two = List.of(ready.path("ready").get(0).path("id").asString(), ready.path("ready").get(1).path("id").asString());
    var ids = Map.of("ids", two);
    if (ready.path("held").size() > 0) biller.post("/billing/appeals", Map.of("ids", List.of(ready.path("held").get(0).path("id").asString()))).is(409);
    var batch = biller.post("/billing/appeals", ids).is(200);
    assertThat(batch.body().path("claims").asInt()).isEqualTo(2);
    assertThat(biller.get("/billing/claims/" + two.getFirst()).path("claim").path("status").asString()).isEqualTo("LEAVING");
    biller.post("/billing/appeals", ids).is(409);
    biller.post("/billing/claims/" + two.getFirst() + "/write-off", Map.of("text", "x")).is(409);
    assertThat(biller.post("/billing/batches/" + batch.text("id") + "/undo", Map.of()).is(200).text("status")).isEqualTo("UNDONE");

    var again = biller.post("/billing/appeals", ids).is(200).text("id");
    rig.sql("billing", "UPDATE batch SET leaves_at = now() WHERE id = '" + again + "'");
    until(() -> biller.get("/billing/claims/" + two.getFirst()).path("claim"), c -> c.path("status").asString().equals("APPEALED"));
    biller.post("/billing/batches/" + again + "/undo", Map.of()).is(409);
    assertThat(biller.get("/billing/batches").path("rows").size()).isEqualTo(2);
  }

  @Test
  void aRefusedClaimIsCorrectedOrGivenUp() {
    var rows = rows(biller.get("/billing/claims?status=DENIED&denial=MEMBER").path("rows")).stream().filter(c -> c.path("hasNote").asBoolean() && c.path("appealBy").asString().compareTo(Clock.today().toString()) > 0).toList();
    var one = rows.get(0);
    var path = "/billing/claims/" + one.path("id").asString();
    biller.post(path + "/fix", Map.of("memberNo", "N-1", "version", 77)).is(409);
    assertThat(biller.post(path + "/fix", Map.of("memberNo", "N-1", "version", one.path("version").asInt())).is(200).text("memberNo")).isEqualTo("N-1");
    biller.post(path + "/fix", Map.of("memberNo", "N-2", "version", one.path("version").asInt() + 1)).is(409);
    var other = "/billing/claims/" + rows.get(1).path("id").asString();
    biller.post(other + "/write-off", Map.of("text", "")).is(422);
    assertThat(biller.post(other + "/write-off", Map.of("text", "The patient moved abroad")).is(200).text("status")).isEqualTo("LOST");
    assertThat(biller.get(other).toString()).contains("moved abroad");
  }

  @Test
  void depositsAndInvoicesAddUp() {
    var off = first(biller.get("/billing/deposits").path("rows"), "status", "OFF");
    var path = "/billing/deposits/" + off.path("id").asString();
    assertThat(biller.get(path).path("claims").size()).isEqualTo(Math.min(100, off.path("claims").asInt()));
    biller.post(path + "/settle", Map.of("text", "")).is(422);
    biller.post(path + "/settle", Map.of("text", "The payer kept a fee")).is(200);
    biller.post(path + "/settle", Map.of("text", "Again")).is(409);

    var invoice = biller.get("/billing/invoices?status=OPEN").path("rows").get(0);
    var pay = "/billing/invoices/" + invoice.path("id").asString();
    int cents = invoice.path("cents").asInt();
    biller.post(pay + "/pay", Map.of("cents", cents + 1, "method", "CARD")).is(422);
    biller.post(pay + "/pay", Map.of("cents", cents, "method", "SHELLS")).is(422);
    biller.post(pay + "/pay", Map.of("cents", 500, "method", "CASH")).is(200);
    assertThat(biller.post(pay + "/pay", Map.of("cents", cents - 500, "method", "CARD")).is(200).text("status")).isEqualTo("PAID");
    assertThat(biller.post(pay + "/refund", Map.of("cents", 500, "method", "CARD", "note", "Paid twice")).is(200).body().path("paidCents").asInt()).isEqualTo(cents - 500);
    biller.post(pay + "/refund", Map.of("cents", cents, "method", "CARD")).is(422);
  }

  /** What a month brought in is the same number on every page that shows it. */
  @Test
  void theSameMonthHasOneNumber() {
    var month = biller.get("/billing/month");
    long paid = rows(month.path("cells")).stream().mapToLong(c -> c.path("paid").asLong()).sum();
    var compared = biller.get("/billing/compare");
    assertThat(compared.path("now").asLong()).isEqualTo(paid);
    long steps = rows(compared.path("steps")).stream().filter(s -> s.path("kind").asString().isEmpty()).mapToLong(s -> s.path("cents").asLong()).sum();
    assertThat(compared.path("before").asLong() + steps).isEqualTo(paid);
    var last = Clock.lastMonth().toString();
    assertThat(rows(biller.get("/billing/revenue").path("months")).stream().filter(m -> m.path("month").asString().equals(last)).mapToLong(m -> m.path("paid").asLong()).sum()).isEqualTo(paid);
  }

  // Staff and clinics

  @Test
  void shiftsFollowPeopleAndTheirVisits() {
    var harbor = clinic("Harbor");
    var licence = Clock.today().plusYears(2).toString();
    var member = new HashMap<String, Object>(Map.of("name", "Sasha Bell", "role", "NURSE", "title", "Registered nurse", "clinicId", harbor, "email", "sasha@alder.test", "phone", "+1 555 0999", "licenceNo", "LIC-1", "licenceUntil", licence, "startsOn", Clock.today().toString(), "active", true));
    member.put("role", "PILOT");
    manager.post("/workforce/staff", member).is(422);
    member.put("role", "NURSE");
    var id = manager.post("/workforce/staff", member).is(200).text("id");
    var day = Clock.today().plusDays(10).toString();
    var shift = new HashMap<String, Object>(Map.of("staffId", id, "clinicId", harbor, "day", day, "from", 480, "to", 960, "role", "NURSE"));
    var saved = manager.post("/workforce/shifts", shift).is(200).text("id");
    assertThat(manager.post("/workforce/shifts", shift).is(422).text("field")).isEqualTo("staffId");
    assertThat(manager.post("/workforce/publish", Map.of("from", day, "clinicId", harbor)).is(200).body().path("count").asInt()).isPositive();
    shift.put("id", saved);
    shift.put("to", 900);
    manager.post("/workforce/shifts", shift).is(200);
    manager.delete("/workforce/shifts/" + saved).is(200);
    assertThat(manager.get("/workforce/staff/" + id).path("member").path("name").asString()).isEqualTo("Sasha Bell");
    member.put("id", id);
    member.put("active", false);
    manager.post("/workforce/staff", member).is(200);

    var busy = rows(manager.get("/workforce/week?from=" + Clock.today()).path("shifts")).stream().filter(s -> s.path("role").asString().equals("PROVIDER") && s.path("day").asString().compareTo(Clock.today().toString()) >= 0).findFirst().orElseThrow();
    assertThat(manager.delete("/workforce/shifts/" + busy.path("id").asString()).is(409).text("message")).contains("Move them first");
  }

  @Test
  void timeOffIsAskedForAndDecided() {
    var rows = manager.get("/workforce/time-off").path("rows");
    var busy = rows(rows).stream().filter(t -> t.path("status").asString().equals("ASKED") && t.path("booked").asInt() > 0).findFirst();
    busy.ifPresent(t -> manager.post("/workforce/time-off/" + t.path("id").asString() + "/decide", Map.of("yes", true)).is(409));
    var nurse = first(manager.get("/workforce/staff?role=NURSE").path("rows"), "role", "NURSE");
    var ask = new HashMap<String, Object>(Map.of("staffId", nurse.path("id").asString(), "from", Clock.today().plusDays(80).toString(), "to", Clock.today().plusDays(70).toString(), "reason", "Holiday"));
    doctor.post("/workforce/time-off", ask).is(422);
    ask.put("to", Clock.today().plusDays(85).toString());
    var id = doctor.post("/workforce/time-off", ask).is(200).text("id");
    doctor.post("/workforce/time-off/" + id + "/decide", Map.of("yes", true)).is(403);
    manager.post("/workforce/time-off/" + id + "/decide", Map.of("yes", true)).is(200);
    manager.post("/workforce/time-off/" + id + "/decide", Map.of("yes", false)).is(409);
  }

  @Test
  void aClinicHasRoomsHoursAndClosedDays() {
    var id = clinic("Fernhill");
    var file = manager.get("/clinics/" + id);
    assertThat(file.path("rooms").size()).isGreaterThan(3);
    var change = new HashMap<String, Object>(Map.of("id", id, "name", "Fernhill", "address", "5 Fern Hill", "phone", "+1 555 0140", "opens", 480, "closes", 500));
    assertThat(manager.post("/clinics", change).is(422).text("field")).isEqualTo("closes");
    change.put("closes", 1080);
    manager.post("/clinics", change).is(200);
    manager.post("/clinics/" + id + "/closed", Map.of("day", Clock.today().plusDays(3).toString(), "reason", "Painting")).is(422);
    var far = Clock.today().plusDays(200);
    manager.post("/clinics/" + id + "/closed", Map.of("day", far.toString(), "reason", "Painting")).is(200);
    var closed = first(manager.get("/clinics/" + id).path("closed"), "day", far.toString());
    manager.delete("/clinics/closed/" + closed.path("id").asString()).is(200);
    manager.post("/clinics", Map.of("name", "Westfield", "address", "1 West Road", "phone", "", "opens", 540, "closes", 1020)).is(200);
    assertThat(manager.get("/locations").path("pulse").path("clinics").size()).isGreaterThanOrEqualTo(4);
  }

  // Findings, questions, reports

  @Test
  void suturesFindingsHaveEvidenceAndNeedAPerson() {
    var all = owner.post("/intelligence/look", Map.of()).is(200).body();
    var denials = first(all.path("open"), "kind", "DENIALS");
    assertThat(denials.path("title").asString()).contains("Eastgate").contains("Crestline Advantage");
    assertThat(denials.path("facts").size()).isGreaterThan(1);
    assertThat(denials.path("sure").size()).isGreaterThan(1);
    var unbilled = first(all.path("open"), "kind", "UNBILLED");
    var path = "/intelligence/findings/" + unbilled.path("id").asString();
    doctor.tryGet(path).is(403);
    int drafts = biller.get("/billing/month").path("drafts").asInt();
    biller.post(path + "/decide", Map.of("yes", true)).is(200);
    assertThat(biller.get("/billing/month").path("drafts").asInt()).isLessThan(drafts);
    owner.post("/intelligence/findings/" + denials.path("id").asString() + "/decide", Map.of("yes", false, "note", "Known already")).is(200);
    assertThat(owner.get("/intelligence/findings").path("decided").toString()).contains("Known already");

    var rule = owner.get("/intelligence/rules").path("rules").get(0);
    owner.put("/intelligence/rules/" + rule.path("kind").asString(), Map.of("active", true, "limit", 0)).is(422);
    owner.put("/intelligence/rules/" + rule.path("kind").asString(), Map.of("active", true, "limit", 9)).is(200);
    owner.put("/intelligence/rules/NOTHING", Map.of("active", true, "limit", 9)).is(404);
    biller.put("/intelligence/rules/" + rule.path("kind").asString(), Map.of("active", false, "limit", 9)).is(403);
  }

  @Test
  void everySuggestedQuestionHasAnAnswer() {
    for (var idea : rows(owner.get("/intelligence/questions").path("ideas"))) {
      var a = owner.post("/intelligence/ask", Map.of("text", idea.asString())).is(200).body();
      assertThat(a.path("headline").asString()).as(idea.asString()).isNotBlank();
      assertThat(a.path("sources").size()).as(idea.asString()).isPositive();
    }
    assertThat(owner.get("/intelligence/questions").path("rows").size()).isGreaterThanOrEqualTo(8);
  }

  @Test
  void aQuestionStaysInsideTheRightsAndTheKnowledge() {
    var lost = owner.post("/intelligence/ask", Map.of("text", "What is the capital of France?")).is(200).body();
    assertThat(lost.path("charts").size()).isZero();
    assertThat(lost.path("ideas").size()).isPositive();
    var money = doctor.post("/intelligence/ask", Map.of("text", "Which payer pays slowest?")).is(200).body();
    assertThat(money.path("charts").size()).isZero();
    owner.post("/intelligence/ask", Map.of("text", " ")).is(422);
    var first = owner.post("/intelligence/ask", Map.of("text", "Why did Eastgate collect less last month?")).is(200).body();
    assertThat(owner.get("/intelligence/questions/" + first.path("id").asString()).path("headline")).isEqualTo(first.path("headline"));
    manager.tryGet("/intelligence/questions/" + first.path("id").asString()).is(404);
    var next = owner.post("/intelligence/ask", Map.of("text", "And at Harbor?", "after", first.path("id").asString())).is(200).body();
    assertThat(next.path("text").asString()).contains("Harbor");
  }

  @ParameterizedTest
  @ValueSource(strings = {"MONEY", "VISITS", "MONTH"})
  void aReportIsADraftUntilSomeoneApprovesIt(String kind) {
    var r = owner.post("/reports", Map.of("kind", kind, "month", Clock.lastMonth().toString())).is(200);
    assertThat(r.body().path("parts").size()).isPositive();
    var path = "/reports/" + r.text("id");
    assertThat(owner.post(path + "/approve", Map.of()).is(200).text("status")).isEqualTo("APPROVED");
    owner.delete(path).is(409);
    var draft = owner.post("/reports", Map.of("kind", kind, "month", Clock.lastMonth().toString(), "clinicId", clinic("Harbor"))).is(200).text("id");
    owner.delete("/reports/" + draft).is(200);
    owner.tryGet("/reports/" + draft).is(404);
    owner.post("/reports", Map.of("kind", kind, "month", "2999-01")).is(422);
    owner.post("/reports", Map.of("kind", "POEM", "month", Clock.lastMonth().toString())).is(422);
  }

  // The gateway itself

  @Test
  void theOverviewShowsEachRoleItsPart() {
    var mine = owner.get("/home");
    assertThat(mine.path("missing").size()).isZero();
    assertThat(mine.path("money").path("cells").size()).isPositive();
    assertThat(mine.path("pulse").path("bookedToday").asInt()).isPositive();
    var forDesk = desk.get("/home");
    assertThat(forDesk.path("money").isNull()).as("%s", forDesk).isTrue();
    assertThat(forDesk.path("patients").path("active").asInt()).isPositive();
    assertThat(owner.get("/reports/flow").path("booked").asInt()).isPositive();
    assertThat(owner.get("/reports/pulse").path("heat").size()).isPositive();
    assertThat(rows(owner.get("/services").path("services"))).hasSize(5).allMatch(s -> s.path("ok").asBoolean());
  }

  @Test
  void theDocumentationNamesEveryShape() {
    var docs = rig.anyone().get("/openapi.json");
    assertThat(docs.path("paths").size()).isGreaterThan(80);
    var claim = docs.path("components").path("schemas").path("Claim").path("properties");
    assertThat(claim.path("paidCents").path("type").asString()).isEqualTo("integer");
    assertThat(docs.path("components").path("schemas").path("Me").path("properties").path("user").path("$ref").asString()).isEqualTo("#/components/schemas/Person");
  }

  @Test
  void openPagesHearAboutChanges() throws Exception {
    var q = owner.ask("/live").build();
    var answer = java.net.http.HttpClient.newHttpClient().send(q, HttpResponse.BodyHandlers.ofLines());
    assertThat(answer.headers().firstValue("Cache-Control").orElse("")).contains("no-transform");
    var lines = answer.body().iterator();
    assertThat(lines.next()).isEqualTo("data: hello");
    lines.next();
    desk.post("/patients", newPatient("Live Line")).is(200);
    var end = Instant.now().plusSeconds(15);
    var heard = "";
    while (!heard.equals("data: changed") && Instant.now().isBefore(end)) heard = lines.next();
    assertThat(heard).isEqualTo("data: changed");
  }

  /** The last test: one service goes away, and only its own part of the page with it. */
  @Test
  @Order(Integer.MAX_VALUE)
  void onePartDownIsNotAllDown() {
    rig.apps.remove("insights").close();
    var home = owner.get("/home");
    assertThat(home.path("missing").toString()).isEqualTo("[\"findings\"]");
    assertThat(home.path("money").path("cells").size()).isPositive();
    assertThat(owner.tryGet("/intelligence/findings").is(503).text("message")).contains("does not answer");
    assertThat(first(owner.get("/services").path("services"), "name", "insights").path("ok").asBoolean()).isFalse();
  }
}
