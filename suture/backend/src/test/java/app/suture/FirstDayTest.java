package app.suture;

import static org.assertj.core.api.Assertions.assertThat;

import app.suture.core.Clock;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** An empty Suture without the sample practice, as a real group of clinics would start. */
class FirstDayTest {
  @Test
  void theFirstPersonBecomesTheOwnerOfAnEmptyPractice() {
    var rig = new Rig(false);
    try {
      var state = rig.anyone().get("/auth/state");
      assertThat(state.path("ready").asBoolean()).isFalse();
      assertThat(state.path("people").size()).isZero();
      var setup = Map.of("organization", "New Practice", "timezone", "UTC", "name", "First Person", "email", "first@practice.test", "password", "long enough");
      var me = rig.new Person(Rig.cookie(rig.anyone().post("/auth/setup", setup).is(200)));
      assertThat(me.get("/auth/me").path("user").path("role").asString()).isEqualTo("OWNER");
      rig.anyone().post("/auth/setup", setup).is(409);
      // Every page has to work with nothing in it.
      for (var path : new String[] {"/home", "/locations", "/patients", "/clinical", "/appointments?from=" + Clock.today(), "/appointments/load", "/appointments/waiting", "/billing/month", "/billing/revenue", "/billing/compare", "/billing/claims", "/billing/appeals", "/billing/deposits", "/billing/invoices", "/workforce/staff", "/workforce/week", "/workforce/time-off", "/clinics", "/intelligence/findings", "/intelligence/questions", "/reports", "/reports/flow", "/reports/pulse", "/admin/people", "/admin/activity"}) me.get(path);
      for (var idea : me.get("/intelligence/questions").path("ideas")) me.post("/intelligence/ask", Map.of("text", idea.asString())).is(200);
      me.post("/reports", Map.of("kind", "MONTH", "month", Clock.lastMonth().toString())).is(200);
      me.post("/intelligence/look", Map.of()).is(200);
      var clinic = me.post("/clinics", Map.of("name", "One", "address", "1 First Street", "phone", "", "opens", 480, "closes", 1020)).is(200).text("id");
      assertThat(me.get("/clinics/" + clinic).path("clinic").path("name").asString()).isEqualTo("One");
    } finally {
      rig.apps.values().forEach(org.springframework.context.ConfigurableApplicationContext::close);
    }
  }
}
