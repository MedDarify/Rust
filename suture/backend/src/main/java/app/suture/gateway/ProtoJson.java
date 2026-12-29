package app.suture.gateway;

import com.google.protobuf.Descriptors.EnumValueDescriptor;
import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Message;
import com.google.protobuf.MessageOrBuilder;
import com.google.protobuf.util.JsonFormat;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.HttpOutputMessage;
import org.springframework.http.MediaType;
import org.springframework.http.converter.AbstractHttpMessageConverter;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * The messages of the contract as JSON. Unlike the converter of Protobuf it writes every field, also the empty ones,
 * and whole numbers as numbers, so the browser never has to guess.
 */
@Component
class ProtoJson extends AbstractHttpMessageConverter<Message> {
  private final JsonMapper json;

  ProtoJson(JsonMapper json) {
    super(MediaType.APPLICATION_JSON);
    this.json = json;
  }

  @Override
  protected boolean supports(Class<?> type) {
    return Message.class.isAssignableFrom(type);
  }

  @Override
  protected Message readInternal(Class<? extends Message> type, HttpInputMessage in) throws IOException {
    try {
      var out = ((Message) type.getMethod("getDefaultInstance").invoke(null)).newBuilderForType();
      JsonFormat.parser().merge(new String(in.getBody().readAllBytes(), StandardCharsets.UTF_8), out);
      return out.build();
    } catch (InvalidProtocolBufferException e) {
      throw new HttpMessageNotReadableException("The request could not be read.", e, in);
    } catch (ReflectiveOperationException e) {
      throw new IllegalStateException(e);
    }
  }

  @Override
  protected void writeInternal(Message m, HttpOutputMessage out) throws IOException {
    out.getBody().write(json.writeValueAsBytes(map(m)));
  }

  static Map<String, Object> map(MessageOrBuilder m) {
    var out = new LinkedHashMap<String, Object>();
    for (var field : m.getDescriptorForType().getFields()) {
      var value = m.getField(field);
      if (field.isMapField()) out.put(field.getJsonName(), entries(field, (List<?>) value));
      else if (field.isRepeated()) out.put(field.getJsonName(), ((List<?>) value).stream().map(ProtoJson::plain).toList());
      else if (field.getJavaType() == FieldDescriptor.JavaType.MESSAGE && !m.hasField(field)) out.put(field.getJsonName(), null);
      else out.put(field.getJsonName(), plain(value));
    }
    return out;
  }

  private static Map<String, Object> entries(FieldDescriptor field, List<?> rows) {
    var out = new LinkedHashMap<String, Object>();
    var type = field.getMessageType();
    for (var row : rows) {
      var e = (Message) row;
      out.put(String.valueOf(e.getField(type.findFieldByNumber(1))), plain(e.getField(type.findFieldByNumber(2))));
    }
    return out;
  }

  private static Object plain(Object value) {
    return switch (value) {
      case MessageOrBuilder m -> map(m);
      case EnumValueDescriptor e -> e.getName();
      default -> value;
    };
  }
}
