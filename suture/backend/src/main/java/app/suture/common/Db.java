package app.suture.common;

import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.Message;
import java.sql.Date;
import java.sql.ResultSetMetaData;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.dao.support.DataAccessUtils;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Reads rows straight into the messages of the contract: a column named "paid_cents" fills the field "paid_cents".
 * Changes go through the entities, so a list can be one query and a change still has its rules in one place.
 */
@Component
public class Db {
  private final NamedParameterJdbcTemplate jdbc;

  Db(NamedParameterJdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  /** Names and values in turn: {@code with("clinic", id, "day", day)}. */
  public static Map<String, Object> with(Object... pairs) {
    var out = new HashMap<String, Object>();
    for (int i = 0; i < pairs.length; i += 2) out.put((String) pairs[i], pairs[i + 1]);
    return out;
  }

  public <M extends Message> List<M> list(M shape, String sql, Map<String, ?> values) {
    return jdbc.query(sql, values, into(shape));
  }

  public <M extends Message> Optional<M> one(M shape, String sql, Map<String, ?> values) {
    return Optional.ofNullable(DataAccessUtils.singleResult(jdbc.query(sql, values, into(shape))));
  }

  public <T> List<T> rows(String sql, Map<String, ?> values, RowMapper<T> mapper) {
    return jdbc.query(sql, values, mapper);
  }

  public long number(String sql, Map<String, ?> values) {
    var n = jdbc.queryForObject(sql, values, Number.class);
    return n == null ? 0 : n.longValue();
  }

  public double decimal(String sql, Map<String, ?> values) {
    var n = jdbc.queryForObject(sql, values, Number.class);
    return n == null ? 0 : n.doubleValue();
  }

  public int run(String sql, Map<String, ?> values) {
    return jdbc.update(sql, values);
  }

  /** Many rows at once, each as a list of values for the question marks. */
  public void fill(String sql, List<Object[]> rows) {
    jdbc.getJdbcTemplate().batchUpdate(sql, rows);
  }

  @SuppressWarnings("unchecked")
  private static <M extends Message> RowMapper<M> into(M shape) {
    return (rs, n) -> {
      var out = shape.newBuilderForType();
      ResultSetMetaData about = rs.getMetaData();
      for (int i = 1; i <= about.getColumnCount(); i++) {
        var field = shape.getDescriptorForType().findFieldByName(about.getColumnLabel(i));
        var value = rs.getObject(i);
        if (field == null) throw new IllegalStateException(shape.getDescriptorForType().getName() + " has no field " + about.getColumnLabel(i));
        if (value != null) out.setField(field, convert(field, value));
      }
      return (M) out.build();
    };
  }

  private static Object convert(FieldDescriptor field, Object value) {
    return switch (field.getJavaType()) {
      case INT -> ((Number) value).intValue();
      case LONG -> ((Number) value).longValue();
      case DOUBLE -> ((Number) value).doubleValue();
      case BOOLEAN -> value;
      default -> switch (value) {
        case Timestamp t -> t.toInstant().toString();
        case OffsetDateTime t -> t.toInstant().toString();
        case Date d -> d.toLocalDate().toString();
        default -> value.toString();
      };
    };
  }
}
