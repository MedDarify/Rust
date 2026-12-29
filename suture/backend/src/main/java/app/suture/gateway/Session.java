package app.suture.gateway;

import app.suture.common.Caller;
import app.suture.common.Peers;
import app.suture.core.Access;
import app.suture.proto.Me;
import app.suture.proto.Token;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Who sent a request. The cookie holds a token, and the identity service knows whose it is. */
@Component
class Session extends OncePerRequestFilter {
  static final String COOKIE = "suture_session";
  private static final Set<String> READS = Set.of("GET", "HEAD", "OPTIONS");

  private final Peers peers;
  private final boolean secure;

  Session(Peers peers, @Value("${COOKIE_SECURE:false}") boolean secure) {
    this.peers = peers;
    this.secure = secure;
  }

  static String token(HttpServletRequest req) {
    if (req.getCookies() != null) for (Cookie c : req.getCookies()) if (c.getName().equals(COOKIE)) return c.getValue();
    return "";
  }

  String sealed(String token, int hours) {
    return ResponseCookie.from(COOKIE, token).httpOnly(true).secure(secure).sameSite("Lax").path("/").maxAge(java.time.Duration.ofHours(hours)).build().toString();
  }

  /** The error goes on to the browser, and later filters still run for the public pages. */
  @Override
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain next) throws ServletException, IOException {
    if (!READS.contains(req.getMethod()) && isForeign(req)) {
      Problems.write(res, HttpStatus.FORBIDDEN, "This request came from another website.", "");
      return;
    }
    var token = token(req);
    Me me = null;
    if (!token.isEmpty() && req.getRequestURI().startsWith("/api/")) {
      try {
        me = peers.identity.whoIs(Token.newBuilder().setToken(token).build());
      } catch (StatusRuntimeException e) {
        if (e.getStatus().getCode() != Status.Code.UNAUTHENTICATED) {
          Problems.write(res, e);
          return;
        }
      }
    }
    if (me == null) {
      next.doFilter(req, res);
      return;
    }
    var rights = new ArrayList<SimpleGrantedAuthority>();
    me.getCanMap().forEach((area, level) -> {
      rights.add(new SimpleGrantedAuthority(area + ":view"));
      if (level.equals(Access.Level.EDIT.name().toLowerCase())) rights.add(new SimpleGrantedAuthority(area + ":edit"));
    });
    SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(me, null, rights));
    var user = me.getUser();
    try {
      Caller.run(new Caller(user.getId(), user.getName(), user.getRole()), () -> {
        try {
          next.doFilter(req, res);
          return null;
        } catch (IOException | ServletException e) {
          throw new Passed(e);
        }
      });
    } catch (Passed e) {
      if (e.getCause() instanceof IOException io) throw io;
      throw (ServletException) e.getCause();
    }
  }

  private static final class Passed extends RuntimeException {
    Passed(Exception cause) {
      super(cause);
    }
  }

  /** A browser names the page a change comes from. Another website can't use the cookie of a signed-in person. */
  private static boolean isForeign(HttpServletRequest req) {
    var site = req.getHeader("Sec-Fetch-Site");
    if (site != null) return !site.equals("same-origin") && !site.equals("none");
    var origin = req.getHeader("Origin");
    if (origin == null) return false;
    // Behind the web app these two already hold the address the browser sees, not the one of the gateway.
    int port = req.getServerPort();
    return !origin.replaceFirst("^https?://", "").equals(req.getServerName() + (port == 80 || port == 443 ? "" : ":" + port));
  }

  @Configuration
  @EnableMethodSecurity
  static class Rules {
    @Bean
    SecurityFilterChain rules(HttpSecurity http, Session session) {
      return http
          .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
          // The session filter refuses changes that come from another website.
          .csrf(c -> c.disable())
          .addFilterBefore(session, UsernamePasswordAuthenticationFilter.class)
          .authorizeHttpRequests(a -> a
              .requestMatchers("/api/auth/state", "/api/auth/login", "/api/auth/logout", "/api/auth/setup", "/api/auth/invite/*").permitAll()
              .requestMatchers("/api/docs/**", "/api/openapi.json/**", "/api/swagger-ui/**", "/api/health").permitAll()
              .requestMatchers("/api/**").authenticated()
              // Health and metrics for the monitor. The port of the gateway is not open to the internet.
              .requestMatchers("/actuator/**").access((who, ctx) -> new org.springframework.security.authorization.AuthorizationDecision(ctx.getRequest().getHeader("X-Forwarded-For") == null))
              .anyRequest().denyAll())
          .exceptionHandling(e -> e
              .authenticationEntryPoint((req, res, x) -> Problems.write(res, HttpStatus.UNAUTHORIZED, "Sign in to go on.", ""))
              .accessDeniedHandler((req, res, x) -> Problems.write(res, HttpStatus.FORBIDDEN, app.suture.common.Problem.notAllowed().getMessage(), "")))
          .build();
    }
  }
}
