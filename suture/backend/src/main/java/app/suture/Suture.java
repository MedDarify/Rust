package app.suture;

import java.util.Map;

import org.springframework.boot.SpringApplication;

import app.suture.billing.BillingApp;
import app.suture.care.CareApp;
import app.suture.gateway.GatewayApp;
import app.suture.identity.IdentityApp;
import app.suture.insights.InsightsApp;
import app.suture.monitor.MonitorApp;
import app.suture.schedule.ScheduleApp;

/**
 * The one door of the jar. SERVICE (or the first argument) says which service
 * comes out.
 */
public final class Suture {

    public static final Map<String, Class<?>> SERVICES = Map.of(
            "identity", IdentityApp.class, "care", CareApp.class, "schedule", ScheduleApp.class, "billing", BillingApp.class,
            "insights", InsightsApp.class, "gateway", GatewayApp.class, "monitor", MonitorApp.class);

    private Suture() {
    }

    public static void main(String[] args) {
        var name = args.length > 0 && !args[0].startsWith("-") ? args[0] : System.getenv("SERVICE");
        var app = SERVICES.get(String.valueOf(name));
        if (app == null) {
            throw new IllegalArgumentException("SERVICE has to be one of " + SERVICES.keySet().stream().sorted().toList());
        }
        start(name, app).run(args);
    }

    public static SpringApplication start(String name, Class<?> app) {
        var start = new SpringApplication(app);
        var isService = !name.equals("gateway") && !name.equals("monitor");
        start.setAdditionalProfiles(isService ? new String[]{"service", name} : new String[]{name});
        return start;
    }
}
