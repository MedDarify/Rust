package app.suture.common;

import app.suture.proto.BillingGrpc;
import app.suture.proto.CareGrpc;
import app.suture.proto.IdentityGrpc;
import app.suture.proto.InboxGrpc;
import app.suture.proto.InsightsGrpc;
import app.suture.proto.ScheduleGrpc;
import io.grpc.Channel;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.grpc.client.GrpcChannelFactory;
import org.springframework.stereotype.Component;

/** The other services. A channel connects on its first call and stays open. */
@Component
public class Peers {
  public static final List<String> NAMES = List.of("identity", "care", "schedule", "billing", "insights");
  private final Map<String, Channel> channels = new LinkedHashMap<>();
  public final IdentityGrpc.IdentityBlockingStub identity;
  public final CareGrpc.CareBlockingStub care;
  public final ScheduleGrpc.ScheduleBlockingStub schedule;
  public final BillingGrpc.BillingBlockingStub billing;
  public final InsightsGrpc.InsightsBlockingStub insights;

  Peers(GrpcChannelFactory factory) {
    NAMES.forEach(name -> channels.put(name, factory.createChannel(name)));
    identity = IdentityGrpc.newBlockingStub(channels.get("identity"));
    care = CareGrpc.newBlockingStub(channels.get("care"));
    schedule = ScheduleGrpc.newBlockingStub(channels.get("schedule"));
    billing = BillingGrpc.newBlockingStub(channels.get("billing"));
    insights = InsightsGrpc.newBlockingStub(channels.get("insights"));
  }

  public Channel channel(String service) {
    return channels.get(service);
  }

  public InboxGrpc.InboxBlockingStub inbox(String service) {
    return InboxGrpc.newBlockingStub(channels.get(service));
  }
}
