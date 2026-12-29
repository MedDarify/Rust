package app.suture.care;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.grpc.server.autoconfigure.security.GrpcServerSecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

/** Patients, their history and the visit notes. */
@SpringBootApplication(
    scanBasePackages = {"app.suture.common", "app.suture.demo", "app.suture.care"},
    exclude = {UserDetailsServiceAutoConfiguration.class, GrpcServerSecurityAutoConfiguration.class})
public class CareApp {}
