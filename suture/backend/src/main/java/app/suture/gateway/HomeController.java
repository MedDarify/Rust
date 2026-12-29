package app.suture.gateway;

import app.suture.common.Caller;
import app.suture.common.Peers;
import app.suture.proto.Find;
import app.suture.proto.Hits;
import com.google.protobuf.Message;
import io.grpc.StatusRuntimeException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Pages that need more than one service. When one of them is down, the rest still shows. */
@Tag(name = "Overview")
@RestController
@RequestMapping("/api")
class HomeController {
  private record Part(String name, String right, Callable<Message> read) {}

  private final Peers peers;

  HomeController(Peers peers) {
    this.peers = peers;
  }

  private static boolean may(Authentication who, String right) {
    return who.getAuthorities().stream().anyMatch(a -> right.equals(a.getAuthority()));
  }

  /** Asks all of them at the same time. What the person may not see is not even asked for. */
  private static Map<String, Object> gather(Authentication who, List<Part> parts) {
    var out = new LinkedHashMap<String, Object>();
    var missing = new ArrayList<String>();
    var caller = Caller.now();
    try (var threads = Executors.newVirtualThreadPerTaskExecutor()) {
      var running = new LinkedHashMap<String, Future<Message>>();
      for (var p : parts) {
        if (!may(who, p.right())) out.put(p.name(), null);
        else running.put(p.name(), threads.submit(() -> Caller.run(caller, () -> call(p.read()))));
      }
      for (var r : running.entrySet()) {
        try {
          out.put(r.getKey(), ProtoJson.map(r.getValue().get()));
        } catch (ExecutionException e) {
          if (!(e.getCause() instanceof StatusRuntimeException s) || Problems.status(s.getStatus().getCode()).value() != 503) throw e.getCause() instanceof RuntimeException x ? x : new IllegalStateException(e);
          out.put(r.getKey(), null);
          missing.add(r.getKey());
        } catch (InterruptedException e) {
          Thread.currentThread().interrupt();
          throw new IllegalStateException(e);
        }
      }
    }
    out.put("missing", missing);
    return out;
  }

  private static Message call(Callable<Message> read) {
    try {
      return read.call();
    } catch (RuntimeException e) {
      throw e;
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  @Operation(summary = "The first page: a month of money, today's visits, patients and what needs a decision")
  @GetMapping("/home")
  Map<String, Object> home(Authentication who, @RequestParam(defaultValue = "") String month, @RequestParam(defaultValue = "") String clinic) {
    var money = Find.newBuilder().setFrom(month).setClinicId(clinic).build();
    var all = Find.newBuilder().setClinicId(clinic).build();
    return gather(who, List.of(
        new Part("money", "billing:view", () -> peers.billing.getMonth(money)),
        new Part("pulse", "schedule:view", () -> peers.schedule.getPulse(all)),
        new Part("patients", "patients:view", () -> peers.care.getCounts(all)),
        new Part("work", "clinical:view", () -> peers.care.getWork(all).toBuilder().clearResults().clearRenewals().clearMessages().clearOpen().build()),
        new Part("findings", "intelligence:view", () -> peers.insights.listFindings(all).toBuilder().clearDecided().build())));
  }

  @Operation(summary = "All clinics side by side: visits and money")
  @GetMapping("/locations")
  Map<String, Object> locations(Authentication who, @RequestParam(defaultValue = "") String month) {
    var start = month.isEmpty() ? app.suture.core.Clock.lastMonth().atDay(1) : app.suture.common.Problem.day(month, "month").withDayOfMonth(1);
    var span = Find.newBuilder().setFrom(start.toString()).setTo(start.plusMonths(1).minusDays(1).toString()).build();
    return gather(who, List.of(
        new Part("pulse", "locations:view", () -> peers.schedule.getPulse(span)),
        new Part("money", "billing:view", () -> peers.billing.getMonth(span))));
  }

  @Operation(summary = "Find a patient, a claim or an invoice")
  @GetMapping("/search")
  Hits search(Authentication who, @RequestParam String q) {
    var out = Hits.newBuilder();
    if (q.strip().length() < 2) return out.build();
    var find = Find.newBuilder().setQ(q).build();
    if (may(who, "patients:view")) out.addAllHits(peers.care.search(find).getHitsList());
    if (may(who, "billing:view")) out.addAllHits(peers.billing.search(find).getHitsList());
    return out.build();
  }
}
