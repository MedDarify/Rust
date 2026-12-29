package app.suture.common;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

/**
 * For the five services behind the gateway. Their only HTTP pages are the health and metrics ones. Those have no
 * port outside the network of the containers, and the monitor reads them.
 */
@Configuration
@Profile("service")
@EnableScheduling
class ServiceConfig {
  @Bean
  SecurityFilterChain open(HttpSecurity http) {
    return http.authorizeHttpRequests(a -> a.anyRequest().permitAll()).csrf(c -> c.ignoringRequestMatchers("/actuator/**")).build();
  }
}
