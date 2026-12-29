package app.suture.insights;

import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Message;
import com.google.protobuf.util.JsonFormat;

/** Keeps a whole message in one column. A field that is new later is empty in the old ones. */
final class Json {
  private Json() {}

  static String write(Message m) {
    try {
      return JsonFormat.printer().omittingInsignificantWhitespace().print(m);
    } catch (InvalidProtocolBufferException e) {
      throw new IllegalStateException(e);
    }
  }

  @SuppressWarnings("unchecked")
  static <M extends Message> M read(String text, M shape) {
    try {
      var out = shape.newBuilderForType();
      JsonFormat.parser().ignoringUnknownFields().merge(text, out);
      return (M) out.build();
    } catch (InvalidProtocolBufferException e) {
      throw new IllegalStateException(e);
    }
  }
}
