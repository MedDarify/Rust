package app.suture.monitor;

import de.codecentric.boot.admin.server.config.EnableAdminServer;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.data.jpa.autoconfigure.DataJpaRepositoriesAutoConfiguration;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;
import org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;

/** Spring Boot Admin: the health, metrics, log levels and settings of every service on one page. */
@EnableAdminServer
@SpringBootApplication(exclude = {DataSourceAutoConfiguration.class, HibernateJpaAutoConfiguration.class, DataJpaRepositoriesAutoConfiguration.class, FlywayAutoConfiguration.class})
public class MonitorApp {
  /** One sign-in for all of it. The services register themselves from inside the network with the same one. */
  @Bean
  SecurityFilterChain locked(HttpSecurity http) {
    return http
        .authorizeHttpRequests(a -> a.requestMatchers("/assets/**", "/login", "/actuator/health").permitAll().anyRequest().authenticated())
        .formLogin(f -> f.loginPage("/login"))
        .logout(l -> l.logoutUrl("/logout"))
        .httpBasic(Customizer.withDefaults())
        .csrf(c -> c.spa().csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse()).ignoringRequestMatchers("/instances", "/instances/*"))
        .build();
  }
}
