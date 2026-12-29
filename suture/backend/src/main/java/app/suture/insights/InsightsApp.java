package app.suture.insights;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.grpc.server.autoconfigure.security.GrpcServerSecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

/** Findings, questions and reports. It owns no facts and asks the other services for them. */
@SpringBootApplication(
    scanBasePackages = {"app.suture.common", "app.suture.demo", "app.suture.insights"},
    exclude = {UserDetailsServiceAutoConfiguration.class, GrpcServerSecurityAutoConfiguration.class})
public class InsightsApp {}
