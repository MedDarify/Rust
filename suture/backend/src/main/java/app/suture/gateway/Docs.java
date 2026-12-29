package app.suture.gateway;

import com.google.protobuf.Descriptors.Descriptor;
import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.Message;
import io.swagger.v3.core.converter.AnnotatedType;
import io.swagger.v3.core.converter.ModelConverter;
import io.swagger.v3.core.converter.ModelConverterContext;
import io.swagger.v3.core.util.Json;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.ArraySchema;
import io.swagger.v3.oas.models.media.BooleanSchema;
import io.swagger.v3.oas.models.media.IntegerSchema;
import io.swagger.v3.oas.models.media.MapSchema;
import io.swagger.v3.oas.models.media.NumberSchema;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import java.util.Iterator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The API documentation. The shapes come straight from the gRPC contracts, so they can't drift apart. */
@Configuration
class Docs {
  @Bean
  OpenAPI about() {
    return new OpenAPI()
        .info(new Info().title("Suture").version("1.0").description("Practice software for a group of clinics. Sign in with POST /api/auth/login first; the cookie does the rest. Money is in whole cents, days look like 2026-12-27."))
        .components(new Components().addSecuritySchemes("cookie", new SecurityScheme().type(SecurityScheme.Type.APIKEY).in(SecurityScheme.In.COOKIE).name(Session.COOKIE)))
        .addSecurityItem(new SecurityRequirement().addList("cookie"));
  }

  @Bean
  ModelConverter contracts() {
    return new ModelConverter() {
      @Override
      public Schema<?> resolve(AnnotatedType type, ModelConverterContext context, Iterator<ModelConverter> chain) {
        var java = Json.mapper().constructType(type.getType());
        if (java != null && Message.class.isAssignableFrom(java.getRawClass()) && java.getRawClass() != Message.class) {
          try {
            var shape = ((Message) java.getRawClass().getMethod("getDefaultInstance").invoke(null)).getDescriptorForType();
            return reference(shape, context);
          } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
          }
        }
        return chain.hasNext() ? chain.next().resolve(type, context, chain) : null;
      }
    };
  }

  private static Schema<?> reference(Descriptor shape, ModelConverterContext context) {
    if (!context.getDefinedModels().containsKey(shape.getName())) {
      var out = new ObjectSchema();
      out.setName(shape.getName());
      context.defineModel(shape.getName(), out);
      for (var f : shape.getFields()) {
        out.addProperty(f.getJsonName(), f.isMapField() ? new MapSchema().additionalProperties(new StringSchema()) : f.isRepeated() ? new ArraySchema().items(plain(f, context)) : plain(f, context));
      }
    }
    return new Schema<>().$ref("#/components/schemas/" + shape.getName());
  }

  private static Schema<?> plain(FieldDescriptor f, ModelConverterContext context) {
    return switch (f.getJavaType()) {
      case MESSAGE -> reference(f.getMessageType(), context);
      case INT -> new IntegerSchema();
      case LONG -> new IntegerSchema().format("int64");
      case DOUBLE, FLOAT -> new NumberSchema();
      case BOOLEAN -> new BooleanSchema();
      default -> new StringSchema();
    };
  }
}
