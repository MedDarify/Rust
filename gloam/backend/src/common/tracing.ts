/**
 * Loaded before anything else: node --import ./dist/common/tracing.js dist/main.js
 * Sends OpenTelemetry traces to OTEL_EXPORTER_OTLP_ENDPOINT, which is Jaeger in docker-compose.yml.
 */
import { register } from 'node:module';

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);
  const { NodeSDK } = await import('@opentelemetry/sdk-node');
  const { OTLPTraceExporter } = await import('@opentelemetry/exporter-trace-otlp-http');
  const { HttpInstrumentation } = await import('@opentelemetry/instrumentation-http');
  const { PgInstrumentation } = await import('@opentelemetry/instrumentation-pg');
  const { NestInstrumentation } = await import('@opentelemetry/instrumentation-nestjs-core');
  const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME ?? 'gloam-api',
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [
      // The health check of Docker every few seconds is noise.
      new HttpInstrumentation({ ignoreIncomingRequestHook: (req) => req.url === '/api/health', ignoreOutgoingRequestHook: () => true }),
      new PgInstrumentation({ requireParentSpan: true }),
      new NestInstrumentation(),
    ],
  });
  sdk.start();
  const stop = () => void sdk.shutdown().catch(() => undefined);
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
