package app.suture.gateway;

import app.suture.common.Calls;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Turns every failure, also those of the services behind, into the same small answer. */
@RestControllerAdvice
class Problems {
  private static final Logger LOG = LoggerFactory.getLogger(Problems.class);

  record Body(String message, String field) {}

  static HttpStatus status(Status.Code code) {
    return switch (code) {
      case INVALID_ARGUMENT -> HttpStatus.UNPROCESSABLE_CONTENT;
      case UNAUTHENTICATED -> HttpStatus.UNAUTHORIZED;
      case PERMISSION_DENIED -> HttpStatus.FORBIDDEN;
      case NOT_FOUND -> HttpStatus.NOT_FOUND;
      case ABORTED -> HttpStatus.CONFLICT;
      case RESOURCE_EXHAUSTED -> HttpStatus.TOO_MANY_REQUESTS;
      case UNAVAILABLE, DEADLINE_EXCEEDED -> HttpStatus.SERVICE_UNAVAILABLE;
      default -> HttpStatus.INTERNAL_SERVER_ERROR;
    };
  }

  private static Body body(StatusRuntimeException e) {
    var status = status(e.getStatus().getCode());
    if (status == HttpStatus.SERVICE_UNAVAILABLE) {
      LOG.warn("A service does not answer: {}", e.getStatus());
      return new Body("A part of Suture does not answer at the moment. Try again shortly.", "");
    }
    if (status == HttpStatus.INTERNAL_SERVER_ERROR) {
      LOG.error("A service failed: {}", e.getStatus());
      return new Body("Something went wrong on the server. Try again in a moment.", "");
    }
    var field = e.getTrailers() == null ? null : e.getTrailers().get(Calls.FIELD);
    return new Body(String.valueOf(e.getStatus().getDescription()), field == null ? "" : field);
  }

  static void write(HttpServletResponse res, StatusRuntimeException e) throws IOException {
    var b = body(e);
    write(res, status(e.getStatus().getCode()), b.message(), b.field());
  }

  static void write(HttpServletResponse res, HttpStatus status, String message, String field) throws IOException {
    res.setStatus(status.value());
    res.setContentType("application/json");
    res.getOutputStream().write(tools.jackson.databind.json.JsonMapper.shared().writeValueAsString(new Body(message, field)).getBytes(StandardCharsets.UTF_8));
  }

  @ExceptionHandler
  ResponseEntity<Body> service(StatusRuntimeException e) {
    return ResponseEntity.status(status(e.getStatus().getCode())).body(body(e));
  }

  @ExceptionHandler
  ResponseEntity<Body> denied(AccessDeniedException e) {
    return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new Body(app.suture.common.Problem.notAllowed().getMessage(), ""));
  }

  @ExceptionHandler
  ResponseEntity<Body> unreadable(HttpMessageNotReadableException e) {
    return ResponseEntity.badRequest().body(new Body("The request could not be read.", ""));
  }

  @ExceptionHandler
  ResponseEntity<Body> other(Exception e) {
    // What Spring itself refuses: a wrong method, an unknown address, a missing part.
    if (e instanceof ErrorResponse r && r.getStatusCode().is4xxClientError()) {
      ProblemDetail d = r.getBody();
      return ResponseEntity.status(r.getStatusCode()).body(new Body(r.getStatusCode().value() == 404 ? "This page doesn't exist." : String.valueOf(d.getDetail()), ""));
    }
    LOG.error("A request failed", e);
    return ResponseEntity.internalServerError().body(new Body("Something went wrong on the server. Try again in a moment.", ""));
  }
}
