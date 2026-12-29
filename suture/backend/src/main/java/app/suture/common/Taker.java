package app.suture.common;

import app.suture.proto.Event;
import com.google.protobuf.Message;

/** A service implements this to hear from the others. Topics it does not know are left alone. */
public interface Taker {
  void take(Event event);

  default <M extends Message> M body(Event event, M shape) {
    return InboxService.read(event, shape);
  }
}
