package app.suture.common;

import app.suture.core.Secrets;
import io.grpc.CallOptions;
import io.grpc.Channel;
import io.grpc.ClientCall;
import io.grpc.ClientInterceptor;
import io.grpc.ForwardingClientCall.SimpleForwardingClientCall;
import io.grpc.ForwardingServerCallListener.SimpleForwardingServerCallListener;
import io.grpc.Metadata;
import io.grpc.MethodDescriptor;
import io.grpc.ServerCall;
import io.grpc.ServerCallHandler;
import io.grpc.ServerInterceptor;
import io.grpc.Status;
import io.grpc.StatusException;
import io.grpc.stub.StreamObserver;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.function.Supplier;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.grpc.client.GlobalClientInterceptor;
import org.springframework.grpc.server.GlobalServerInterceptor;
import org.springframework.grpc.server.exception.GrpcExceptionHandler;

/** What every gRPC call carries: the secret of the services, and who asks. */
@Configuration
public class Calls {
  static final Metadata.Key<String> SECRET = key("x-secret");
  static final Metadata.Key<String> ID = key("x-user");
  static final Metadata.Key<String> NAME = key("x-name");
  static final Metadata.Key<String> ROLE = key("x-role");
  public static final Metadata.Key<String> FIELD = key("x-field");
  private static final String HEALTH = "grpc.health.v1.Health";

  private static Metadata.Key<String> key(String name) {
    return Metadata.Key.of(name, Metadata.ASCII_STRING_MARSHALLER);
  }

  /** Headers are plain ASCII, and names are not. */
  private static String pack(String text) {
    return Base64.getEncoder().encodeToString(text.getBytes(StandardCharsets.UTF_8));
  }

  private static String unpack(String text) {
    return text == null ? "" : new String(Base64.getDecoder().decode(text), StandardCharsets.UTF_8);
  }

  /** Runs the work and answers with what it returns. Failures go to {@link #failures}. */
  public static <T> void reply(StreamObserver<T> out, Supplier<T> work) {
    out.onNext(work.get());
    out.onCompleted();
  }

  @Bean
  @GlobalClientInterceptor
  ClientInterceptor callerOut(@Value("${suture.internal-token}") String secret) {
    return new ClientInterceptor() {
      @Override
      public <Q, A> ClientCall<Q, A> interceptCall(MethodDescriptor<Q, A> method, CallOptions options, Channel next) {
        var who = Caller.now();
        var limited = options.getDeadline() == null ? options.withDeadlineAfter(Duration.ofSeconds(15)) : options;
        return new SimpleForwardingClientCall<>(next.newCall(method, limited)) {
          @Override
          public void start(Listener<A> listener, Metadata headers) {
            headers.put(SECRET, secret);
            headers.put(ID, who.id());
            headers.put(NAME, pack(who.name()));
            headers.put(ROLE, who.role());
            super.start(listener, headers);
          }
        };
      }
    };
  }

  @Bean
  @GlobalServerInterceptor
  ServerInterceptor callerIn(@Value("${suture.internal-token}") String secret) {
    return new ServerInterceptor() {
      @Override
      public <Q, A> ServerCall.Listener<Q> interceptCall(ServerCall<Q, A> call, Metadata headers, ServerCallHandler<Q, A> next) {
        if (HEALTH.equals(call.getMethodDescriptor().getServiceName())) return next.startCall(call, headers);
        var given = headers.get(SECRET);
        if (given == null || !Secrets.same(given, secret)) {
          call.close(Status.UNAUTHENTICATED.withDescription("Only the services of Suture may call this."), new Metadata());
          return new ServerCall.Listener<>() {};
        }
        var who = new Caller(headers.get(ID), unpack(headers.get(NAME)), headers.get(ROLE));
        // The method itself runs in onHalfClose, once the whole request is there.
        return new SimpleForwardingServerCallListener<>(next.startCall(call, headers)) {
          @Override
          public void onHalfClose() {
            Caller.run(who, () -> {
              super.onHalfClose();
              return null;
            });
          }
        };
      }
    };
  }

  @Bean
  GrpcExceptionHandler failures() {
    var log = LoggerFactory.getLogger(Calls.class);
    return error -> switch (error) {
      case Problem p -> {
        var trailers = new Metadata();
        if (!p.field().isEmpty()) trailers.put(FIELD, p.field());
        yield new StatusException(status(p.kind()).withDescription(p.getMessage()), trailers);
      }
      case OptimisticLockingFailureException e -> new StatusException(Status.ABORTED.withDescription("Someone else changed this in the meantime. Load it again."));
      case DataIntegrityViolationException e -> {
        log.warn("The database refused a change", e);
        yield new StatusException(Status.ABORTED.withDescription("This does not fit with what is already there. Load the page again."));
      }
      // An answer of another service goes on as it is.
      case io.grpc.StatusRuntimeException e -> new StatusException(e.getStatus(), e.getTrailers());
      default -> {
        log.error("A call failed", error);
        yield new StatusException(Status.INTERNAL.withDescription("Something went wrong."));
      }
    };
  }

  private static Status status(Problem.Kind kind) {
    return switch (kind) {
      case WRONG -> Status.INVALID_ARGUMENT;
      case SIGNED_OUT -> Status.UNAUTHENTICATED;
      case NOT_ALLOWED -> Status.PERMISSION_DENIED;
      case GONE -> Status.NOT_FOUND;
      case CLASH -> Status.ABORTED;
      case SLOW_DOWN -> Status.RESOURCE_EXHAUSTED;
    };
  }
}
