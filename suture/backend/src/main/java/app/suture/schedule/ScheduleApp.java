package app.suture.schedule;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.grpc.server.autoconfigure.security.GrpcServerSecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

/** Clinics, rooms, staff and the calendar. */
@SpringBootApplication(
    scanBasePackages = {"app.suture.common", "app.suture.demo", "app.suture.schedule"},
    exclude = {UserDetailsServiceAutoConfiguration.class, GrpcServerSecurityAutoConfiguration.class})
public class ScheduleApp {}
