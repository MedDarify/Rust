package app.suture.common;

import static app.suture.common.Calls.reply;

import app.suture.proto.Empty;
import app.suture.proto.Event;
import app.suture.proto.InboxGrpc;
import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Message;
import com.google.protobuf.util.JsonFormat;
import io.grpc.stub.StreamObserver;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.grpc.server.service.GrpcService;
import org.springframework.transaction.support.TransactionTemplate;

/** Takes the messages other services send. The same one can come twice; it counts once. */
@GrpcService
@Profile("service")
class InboxService extends InboxGrpc.InboxImplBase {
  private final Db db;
  private final TransactionTemplate tx;
  private final List<Taker> takers;

  InboxService(Db db, TransactionTemplate tx, List<Taker> takers) {
    this.db = db;
    this.tx = tx;
    this.takers = takers;
  }

  @Override
  public void take(Event event, StreamObserver<Empty> out) {
    reply(out, () -> {
      tx.executeWithoutResult(s -> {
        int fresh = db.run("INSERT INTO taken (id) VALUES (:id) ON CONFLICT DO NOTHING", Db.with("id", UUID.fromString(event.getId())));
        if (fresh == 1) takers.forEach(t -> t.take(event));
      });
      return Empty.getDefaultInstance();
    });
  }

  @SuppressWarnings("unchecked")
  static <M extends Message> M read(Event event, M shape) {
    try {
      var out = shape.newBuilderForType();
      JsonFormat.parser().ignoringUnknownFields().merge(event.getBody(), out);
      return (M) out.build();
    } catch (InvalidProtocolBufferException e) {
      throw new IllegalArgumentException("Cannot read " + event.getTopic(), e);
    }
  }
}
