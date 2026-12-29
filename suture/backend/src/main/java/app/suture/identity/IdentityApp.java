package app.suture.identity;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.grpc.server.autoconfigure.security.GrpcServerSecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

/** People, sign-in, invitations and the activity log. */
@SpringBootApplication(
    scanBasePackages = {"app.suture.common", "app.suture.demo", "app.suture.identity"},
    exclude = {UserDetailsServiceAutoConfiguration.class, GrpcServerSecurityAutoConfiguration.class})
public class IdentityApp {}
