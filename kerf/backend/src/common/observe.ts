import { writeFileSync } from 'node:fs';
import type { DynamicModule, INestApplicationContext, Type } from '@nestjs/common';
import { SerializedGraph } from '@nestjs/core';
import { DevtoolsModule } from '@nestjs/devtools-integration';
import { createObserveModule } from '@nestjs/observe';
import type { Metadata } from '@grpc/grpc-js';
import { isRoutine } from './context.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

/** Off until the keys are set, so nothing leaves this computer by itself. */
export const observing = () => Boolean(process.env.OBSERVE_APP_KEY && process.env.OBSERVE_APP_SECRET);
/** Devtools can read the whole module graph and run code in it, so it never runs in production. */
export const devtools = () => process.env.DEVTOOLS === 'true' && process.env.NODE_ENV !== 'production';

/** First in the imports of every service: Observe wants to be there before the rest. */
export function watchers(name: string): (DynamicModule | Type)[] {
  return [
    ObserveModule.forRoot({
      serviceId: `kerf-${name}`,
      appKey: process.env.OBSERVE_APP_KEY,
      appSecret: process.env.OBSERVE_APP_SECRET,
      enabled: observing(),
      openTelemetry: observing(),
      http: {
        // Docker asks every few seconds. That alone would use up most of the free events of a month.
        ignore: ['/api/health'],
        // Whoever has the link of an invitation can use it.
        queryParamsObfuscateRegex: /(?<=\/invite\/)[^/?#]+/g,
      },
      // The agents read all machines every ten minutes. Jaeger still shows those calls, and the log their failures.
      grpc: { ignore: (call: { metadata: Metadata }) => isRoutine(call.metadata) },
    }),
    ...(devtools() ? [DevtoolsModule.register({ http: true, port: Number(process.env.DEVTOOLS_PORT ?? 8000) })] : []),
  ];
}
/** Options for NestFactory. */
export const factoryOptions = () => ({ instrument: ObserveInstrument, snapshot: devtools() || Boolean(process.env.GRAPH_FILE), preview: Boolean(process.env.GRAPH_FILE), logger: ['error' as const, 'warn' as const, 'log' as const] });

/** For "npm run graphs": writes down how the modules hang together, and stops before anything connects. */
export function saveGraph(app: INestApplicationContext) {
  if (!process.env.GRAPH_FILE) return;
  writeFileSync(process.env.GRAPH_FILE, app.get(SerializedGraph).toString());
  process.exit(0);
}
