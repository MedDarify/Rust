package app.suture.gateway;

import app.suture.common.Peers;
import io.grpc.StatusRuntimeException;
import io.grpc.health.v1.HealthCheckRequest;
import io.grpc.health.v1.HealthCheckResponse.ServingStatus;
import io.grpc.health.v1.HealthGrpc;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Tells open pages that something changed, so they load it again. It never says what it was. */
@Tag(name = "Live")
@RestController
@RequestMapping("/api")
class Live {
  record ServiceState(String name, String about, boolean ok, double ms) {}

  private static final Map<String, String> ABOUT = Map.of(
      "identity", "People, sign-in and the activity log", "care", "Patients, results and visit notes", "schedule", "Clinics, rooms, staff and the calendar",
      "billing", "Claims, appeals, deposits and invoices", "insights", "Findings, questions and reports");

  private final ConcurrentLinkedQueue<SseEmitter> open = new ConcurrentLinkedQueue<>();
  private final AtomicLong changedAt = new AtomicLong();
  private final Peers peers;
  private final String traces;
  private final String monitor;
  private final Instant since = Instant.now();

  Live(Peers peers, @Value("${TRACES_URL:}") String traces, @Value("${MONITOR_URL:}") String monitor) {
    this.peers = peers;
    this.traces = traces;
    this.monitor = monitor;
  }

  @Operation(summary = "A line that stays open and says when something changed")
  @GetMapping(path = "/live", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
  SseEmitter live(HttpServletResponse res) {
    // Whoever zips this on the way would collect it first, and nothing would arrive.
    res.setHeader("Cache-Control", "no-cache, no-transform");
    var line = new SseEmitter(TimeUnit.MINUTES.toMillis(30));
    line.onCompletion(() -> open.remove(line));
    line.onTimeout(line::complete);
    line.onError(e -> open.remove(line));
    open.add(line);
    send(line, "hello");
    return line;
  }

  private void send(SseEmitter line, String text) {
    try {
      line.send(SseEmitter.event().data(text));
    } catch (IOException | IllegalStateException e) {
      open.remove(line);
    }
  }

  /** A comment every 20 seconds keeps the line open. Two seconds after a change it also says so once more, for what the other services did with it. */
  @Scheduled(fixedRate = 1000)
  void beat() {
    long now = System.currentTimeMillis() / 1000;
    long changed = changedAt.get();
    if (changed > 0 && now - changed >= 2 && changedAt.compareAndSet(changed, 0)) open.forEach(l -> send(l, "changed"));
    else if (now % 20 == 0) open.forEach(l -> send(l, "beat"));
  }

  void changed() {
    changedAt.set(System.currentTimeMillis() / 1000);
    open.forEach(l -> send(l, "changed"));
  }

  @Operation(summary = "Is the gateway up")
  @GetMapping("/health")
  Map<String, Boolean> health() {
    return Map.of("ok", true);
  }

  @Operation(summary = "Every service, asked with the standard gRPC health check")
  @PreAuthorize("hasAuthority('admin:view')")
  @GetMapping("/services")
  Map<String, Object> services() {
    var rows = Peers.NAMES.parallelStream().map(this::state).toList();
    return Map.of("since", since.toString(), "services", rows, "links", Map.of("docs", "/api/docs", "traces", traces, "monitor", monitor));
  }

  private ServiceState state(String name) {
    long from = System.nanoTime();
    boolean ok;
    try {
      ok = HealthGrpc.newBlockingStub(peers.channel(name)).withDeadlineAfter(1500, TimeUnit.MILLISECONDS).check(HealthCheckRequest.getDefaultInstance()).getStatus() == ServingStatus.SERVING;
    } catch (StatusRuntimeException e) {
      ok = false;
    }
    return new ServiceState(name, ABOUT.get(name), ok, Math.round((System.nanoTime() - from) / 100_000.0) / 10.0);
  }

  @Configuration
  @EnableScheduling
  static class Listen implements WebMvcConfigurer {
    private final Live live;

    Listen(Live live) {
      this.live = live;
    }

    /** Every change goes through here, so this is the one place that has to know. */
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
      registry.addInterceptor(new HandlerInterceptor() {
        @Override
        public void afterCompletion(HttpServletRequest req, HttpServletResponse res, Object handler, Exception error) {
          if (!List.of("GET", "HEAD", "OPTIONS").contains(req.getMethod()) && res.getStatus() < 300 && !req.getRequestURI().startsWith("/api/auth/")) live.changed();
        }
      });
    }
  }
}
