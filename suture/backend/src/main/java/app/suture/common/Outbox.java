package app.suture.common;

import app.suture.proto.Event;
import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Message;
import com.google.protobuf.util.JsonFormat;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Messages for other services. Each is written in the same transaction as the change it is about, so none is lost
 * and none is sent for a change that did not happen. The receiver may see one twice and takes it once.
 */
@Component
@Profile("service")
public class Outbox {
  private static final Logger LOG = LoggerFactory.getLogger(Outbox.class);
  private final Db db;
  private final Peers peers;
  private final TransactionTemplate tx;
  private final String service;

  record Row(UUID id, String target, Event event, int tries) {}

  Outbox(Db db, Peers peers, TransactionTemplate tx, @Value("${spring.application.name}") String service) {
    this.db = db;
    this.peers = peers;
    this.tx = tx;
    this.service = service;
  }

  /** Tells one other service. */
  public void tell(String target, String topic, Message body) {
    try {
      put(target, topic, JsonFormat.printer().omittingInsignificantWhitespace().print(body));
    } catch (InvalidProtocolBufferException e) {
      throw new IllegalStateException(e);
    }
  }

  /** Puts a line in the activity log. "target" is the page it is about. */
  public void log(String text, String target) {
    tell("identity", "log", app.suture.proto.LogLine.newBuilder().setActor(Caller.now().name()).setService(service).setText(text).setTarget(target).build());
  }

  private void put(String target, String topic, String body) {
    db.run("INSERT INTO outbox (id, target, topic, body, actor) VALUES (:id, :target, :topic, :body, :actor)",
        Db.with("id", UUID.randomUUID(), "target", target, "topic", topic, "body", body, "actor", Caller.now().name()));
  }

  @Scheduled(fixedDelay = 700, initialDelay = 3000)
  public void send() {
    for (var target : Peers.NAMES) {
      while (Boolean.TRUE.equals(tx.execute(s -> sendSome(target)))) LOG.debug("More for {}", target);
    }
  }

  /** The oldest row of a target waits for its next try, and the others stay behind it: order matters. */
  private boolean sendSome(String target) {
    var rows = db.rows("""
        SELECT id, target, topic, body, actor, at, tries, next_at <= now() AS due FROM outbox
        WHERE sent_at IS NULL AND target = :target ORDER BY seq LIMIT 50 FOR UPDATE SKIP LOCKED""", Db.with("target", target),
        (rs, n) -> rs.getBoolean("due") || n > 0 ? new Row(rs.getObject("id", UUID.class), rs.getString("target"), Event.newBuilder().setId(rs.getString("id"))
            .setTopic(rs.getString("topic")).setBody(rs.getString("body")).setActor(rs.getString("actor")).setAt(rs.getTimestamp("at").toInstant().toString()).build(), rs.getInt("tries")) : null);
    if (rows.isEmpty() || rows.getFirst() == null) return false;
    for (var row : rows) {
      try {
        Caller.run(new Caller("", row.event().getActor(), ""), () -> peers.inbox(target).take(row.event()));
        db.run("UPDATE outbox SET sent_at = now() WHERE id = :id", Db.with("id", row.id()));
      } catch (StatusRuntimeException e) {
        db.run("UPDATE outbox SET tries = tries + 1, next_at = now() + make_interval(secs => :wait) WHERE id = :id", Db.with("id", row.id(), "wait", backoff(row.tries() + 1)));
        LOG.warn("\"{}\" for {} waits: {}", row.event().getTopic(), target, e.getStatus());
        return false;
      }
    }
    return rows.size() == 50;
  }

  /** 2, 4, 8 … seconds, and never more than five minutes. */
  static int backoff(int tries) {
    return Math.min(1 << Math.min(tries, 9), 300);
  }

  @Scheduled(cron = "0 17 3 * * *")
  public void clean() {
    db.run("DELETE FROM outbox WHERE sent_at < now() - interval '7 days'", Db.with());
    db.run("DELETE FROM taken WHERE at < now() - interval '30 days'", Db.with());
  }
}
