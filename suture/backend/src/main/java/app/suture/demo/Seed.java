package app.suture.demo;

import app.suture.common.Db;
import app.suture.core.Clock;
import java.time.Instant;
import java.util.function.Consumer;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Loads the part of a service of the sample practice, once, before the service takes its first call. */
@Component
@Profile("service")
public class Seed {
  private final Db db;
  private final TransactionTemplate tx;
  private final String password;
  private final int months;

  Seed(Db db, TransactionTemplate tx, @Value("${suture.demo-password}") String password, @Value("${suture.demo-months}") int months) {
    this.db = db;
    this.tx = tx;
    this.password = password;
    this.months = months;
  }

  public boolean isDemo() {
    return !password.isEmpty();
  }

  public String password() {
    return password;
  }

  public void once(Runnable load) {
    if (!isDemo()) return;
    tx.executeWithoutResult(s -> {
      db.rows("SELECT pg_advisory_xact_lock(1)", Db.with(), (rs, n) -> n);
      if (db.number("SELECT count(*) FROM seeded", Db.with()) > 0) return;
      long from = System.nanoTime();
      load.run();
      db.run("INSERT INTO seeded DEFAULT VALUES", Db.with());
      LoggerFactory.getLogger(Seed.class).info("The sample practice is ready after {} ms", (System.nanoTime() - from) / 1_000_000);
    });
  }

  public void withPlan(Consumer<Plan> load) {
    once(() -> load.accept(new Plan(Clock.today(), Clock.minuteOf(Instant.now()), months)));
  }
}
