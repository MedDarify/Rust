package app.suture.billing;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.grpc.server.autoconfigure.security.GrpcServerSecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

/** Claims, denials, appeals, deposits and invoices. */
@SpringBootApplication(
    scanBasePackages = {"app.suture.common", "app.suture.demo", "app.suture.billing"},
    exclude = {UserDetailsServiceAutoConfiguration.class, GrpcServerSecurityAutoConfiguration.class})
public class BillingApp {}
