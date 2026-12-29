/**
 * Loaded before anything else: node --import ./dist/shared/tracing.js dist/api/main.js
 * Sends OpenTelemetry traces to OTEL_EXPORTER_OTLP_ENDPOINT, which is Jaeger in docker-compose.yml.
 * The trace travels in the headers of the Kafka messages, so one question shows up as one line through all services.
 */
import { register } from 'node:module';

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);
  const { NodeSDK } = await import('@opentelemetry/sdk-node');
  const { OTLPTraceExporter } = await import('@opentelemetry/exporter-trace-otlp-http');
  const { HttpInstrumentation } = await import('@opentelemetry/instrumentation-http');
  const { KafkaJsInstrumentation } = await import('@opentelemetry/instrumentation-kafkajs');
  const { PgInstrumentation } = await import('@opentelemetry/instrumentation-pg');
  const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME ?? 'porchlight',
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [
      // The health check of Docker every few seconds is noise.
      new HttpInstrumentation({ ignoreIncomingRequestHook: (req) => req.url === '/api/health', ignoreOutgoingRequestHook: () => true }),
      new KafkaJsInstrumentation(),
      new PgInstrumentation({ requireParentSpan: true }),
    ],
  });
  sdk.start();
  const stop = () => void sdk.shutdown().catch(() => undefined);
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
