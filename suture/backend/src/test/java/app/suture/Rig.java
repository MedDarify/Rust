package app.suture;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import org.springframework.context.ConfigurableApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * All services and the gateway, started for real on free ports with their own databases. The tests talk to them the way
 * a browser does. TEST_DATABASE is a Postgres where databases can be made, such as localhost:5436.
 */
final class Rig {
  static final String SERVER = System.getenv().getOrDefault("TEST_DATABASE", "localhost:5436");
  static final String PASSWORD = "suture-demo";
  static final JsonMapper JSON = JsonMapper.shared();
  private static final List<String> SERVICES = List.of("identity", "care", "schedule", "billing", "insights");
  private static Rig running;

  final Map<String, ConfigurableApplicationContext> apps = new HashMap<>();
  final String url;
  private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();

  record Answer(int status, JsonNode body, HttpResponse<String> raw) {
    Answer is(int wanted) {
      assertThat(status).as("%s %s", raw.uri(), raw.body()).isEqualTo(wanted);
      return this;
    }

    String text(String name) {
      return body.path(name).asString();
    }
  }

  static synchronized Rig get() {
    if (running == null) running = new Rig(true);
    return running;
  }

  /** The clock of the clinics always says about eleven in the morning, so today has visits in every state. */
  private static void setClock() {
    if (System.getProperty("clinic.timezone") != null) return;
    int off = 11 - Instant.now().atZone(ZoneOffset.UTC).getHour();
    if (off < -12) off += 24;
    System.setProperty("clinic.timezone", off == 0 ? "UTC" : "Etc/GMT" + (off > 0 ? "-" : "+") + Math.abs(off));
  }

  Rig(boolean demo) {
    setClock();
    var prefix = demo ? "suture_test_" : "suture_empty_";
    var ports = new HashMap<String, Integer>();
    try (var c = DriverManager.getConnection("jdbc:postgresql://" + SERVER + "/postgres", "suture", "suture"); var s = c.createStatement()) {
      for (var name : SERVICES) {
        s.execute("DROP DATABASE IF EXISTS " + prefix + name + " WITH (FORCE)");
        s.execute("CREATE DATABASE " + prefix + name);
        ports.put(name, port());
      }
    } catch (SQLException e) {
      throw new IllegalStateException("The tests need a Postgres on " + SERVER + ": docker run -d --rm -p 5436:5432 -e POSTGRES_USER=suture -e POSTGRES_PASSWORD=suture postgres:18-alpine", e);
    }
    ports.put("gateway", port());
    url = "http://localhost:" + ports.get("gateway");
    // One after the other: Spring Boot sets system properties while it starts.
    for (var name : List.of("identity", "care", "schedule", "billing", "insights", "gateway")) {
      var args = new ArrayList<String>();
      SERVICES.forEach(s -> args.add("--spring.grpc.client.channel." + s + ".target=localhost:" + ports.get(s)));
      args.addAll(List.of("--suture.demo-password=" + (demo ? PASSWORD : ""), "--suture.demo-months=4", "--logging.level.root=warn"));
      if (name.equals("gateway")) args.add("--server.port=" + ports.get(name));
      else args.addAll(List.of("--spring.grpc.server.port=" + ports.get(name), "--spring.datasource.url=jdbc:postgresql://" + SERVER + "/" + prefix + name));
      apps.put(name, Suture.start(name, Suture.SERVICES.get(name)).run(args.toArray(String[]::new)));
    }
  }

  private static int port() {
    try (var s = new ServerSocket(0)) {
      return s.getLocalPort();
    } catch (IOException e) {
      throw new IllegalStateException(e);
    }
  }

  void sql(String service, String sql) throws SQLException {
    try (var c = DriverManager.getConnection("jdbc:postgresql://" + SERVER + "/suture_test_" + service, "suture", "suture"); var s = c.createStatement()) {
      s.execute(sql);
    }
  }

  Person signIn(String who) {
    return new Person(cookie(anyone().post("/auth/login", Map.of("email", who + "@suture.test", "password", PASSWORD)).is(200)));
  }

  Person anyone() {
    return new Person("");
  }

  static String cookie(Answer a) {
    return a.raw().headers().firstValue("Set-Cookie").orElseThrow().split(";")[0];
  }

  /** Someone in front of a browser. */
  final class Person {
    final String cookie;

    Person(String cookie) {
      this.cookie = cookie;
    }

    HttpRequest.Builder ask(String path) {
      return HttpRequest.newBuilder(URI.create(url + "/api" + path)).header("Cookie", cookie).header("Content-Type", "application/json").header("User-Agent", "Mozilla/5.0 (Macintosh; Mac OS X) Chrome/140 Safari/537");
    }

    Answer send(HttpRequest q) {
      try {
        var a = http.send(q, HttpResponse.BodyHandlers.ofString());
        return new Answer(a.statusCode(), a.body().startsWith("{") ? JSON.readTree(a.body()) : JSON.createObjectNode(), a);
      } catch (IOException e) {
        throw new IllegalStateException(e);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw new IllegalStateException(e);
      }
    }

    JsonNode get(String path) {
      return send(ask(path).build()).is(200).body();
    }

    Answer tryGet(String path) {
      return send(ask(path).build());
    }

    Answer post(String path, Object body) {
      return send(ask(path).POST(json(body)).build());
    }

    Answer put(String path, Object body) {
      return send(ask(path).PUT(json(body)).build());
    }

    Answer delete(String path) {
      return send(ask(path).DELETE().build());
    }

    private HttpRequest.BodyPublisher json(Object body) {
      return HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body), StandardCharsets.UTF_8);
    }
  }

  /** Messages between services take a moment. */
  static JsonNode until(Callable<JsonNode> read, java.util.function.Predicate<JsonNode> good) {
    var end = Instant.now().plus(Duration.ofSeconds(20));
    try {
      while (true) {
        var now = read.call();
        if (good.test(now)) return now;
        assertThat(Instant.now()).as("still %s", now).isBefore(end);
        Thread.sleep(200);
      }
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }
}
