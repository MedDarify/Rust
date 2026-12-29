import type { Metadata } from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { type DynamicModule, Inject, Injectable, Module, type OnModuleInit, Optional } from '@nestjs/common';
import { type ClientGrpc, ClientsModule, Transport } from '@nestjs/microservices';
import { firstValueFrom, type Observable } from 'rxjs';
import type { AgentsClient } from '../gen/kerf/agents.js';
import type { IdentityClient } from '../gen/kerf/identity.js';
import type { ProductionClient } from '../gen/kerf/production.js';
import type { SalesClient } from '../gen/kerf/sales.js';
import type { SupplyClient } from '../gen/kerf/supply.js';
import { call, toMetadata } from './context.js';
import { isDown } from './problem.js';
import { loader, protoOf, type ServiceName, urlOf } from './services.js';

/** A generated client whose methods return promises and pass on who is asking. */
type Promised<T> = { [K in keyof T]: T[K] extends (request: infer Q, metadata?: Metadata) => Observable<infer R> ? (request: Q) => Promise<R> : never };

/** Methods that give the same result when they are called twice. The others are only tried again when the first try never left. */
const SAFE = /^(Get|List|Search|Check|Reserve|Release|Issue$|Produce|Ship$|Unship|NoteWorkOrder|Record$)/;

/** Every call gives up after five seconds, except the stream of the floor, which has no end. */
export function channelOptions(name: ServiceName) {
  const [service, methods] = Object.entries(loadSync(protoOf(name), loader)).find(([, d]) => !('format' in d)) ?? [name, {}];
  const names = Object.keys(methods).filter((m) => m !== 'WatchFloor');
  const pick = (safe: boolean) => names.filter((m) => SAFE.test(m) === safe).map((method) => ({ service, method }));
  return {
    'grpc.service_config': JSON.stringify({
      methodConfig: [
        { name: pick(false), timeout: '5s' },
        { name: pick(true), timeout: '5s', retryPolicy: { maxAttempts: 4, initialBackoff: '0.15s', maxBackoff: '1.5s', backoffMultiplier: 2.5, retryableStatusCodes: ['UNAVAILABLE'] } },
      ],
    }),
    'grpc.initial_reconnect_backoff_ms': 250,
    'grpc.max_reconnect_backoff_ms': 3000,
  };
}

export type PeerStats = { calls: number; failed: number; ms: number };

/** The other services. A service only gets the ones it asked for. */
@Injectable()
export class Peers implements OnModuleInit {
  identity: Promised<IdentityClient>;
  production: Promised<ProductionClient>;
  supply: Promised<SupplyClient>;
  sales: Promised<SalesClient>;
  agents: Promised<AgentsClient>;
  /** The floor sends a stream, so it isn't a promise. */
  watchFloor: () => ReturnType<ProductionClient['watchFloor']>;
  readonly stats: Partial<Record<ServiceName, PeerStats>> = {};

  constructor(
    @Optional() @Inject('identity') private readonly a?: ClientGrpc,
    @Optional() @Inject('production') private readonly b?: ClientGrpc,
    @Optional() @Inject('supply') private readonly c?: ClientGrpc,
    @Optional() @Inject('sales') private readonly d?: ClientGrpc,
    @Optional() @Inject('agents') private readonly e?: ClientGrpc,
  ) {}

  onModuleInit() {
    this.identity = this.wrap('identity', 'Identity', this.a);
    this.production = this.wrap('production', 'Production', this.b);
    this.supply = this.wrap('supply', 'Supply', this.c);
    this.sales = this.wrap('sales', 'Sales', this.d);
    this.agents = this.wrap('agents', 'Agents', this.e);
    this.watchFloor = () => {
      if (!this.b) throw new Error('This service did not ask for "production".');
      return this.b.getService<ProductionClient>('Production').watchFloor({}, toMetadata(call()));
    };
  }

  private wrap<T extends object>(name: ServiceName, service: string, client?: ClientGrpc): Promised<T> {
    if (!client) return undefined as unknown as Promised<T>;
    const stats = (this.stats[name] = { calls: 0, failed: 0, ms: 0 });
    const real = client.getService<Record<string, (request: unknown, metadata: Metadata) => Observable<unknown>>>(service);
    const made = Object.keys(real).map((method) => [
      method,
      async (request: unknown) => {
        const from = performance.now();
        try {
          return await firstValueFrom(real[method](request, toMetadata(call())));
        } catch (error) {
          if (isDown(error)) stats.failed += 1;
          throw error;
        } finally {
          stats.calls += 1;
          stats.ms += performance.now() - from;
        }
      },
    ]);
    return Object.fromEntries(made) as Promised<T>;
  }
}

@Module({})
export class PeersModule {
  static to(...names: ServiceName[]): DynamicModule {
    const clients = ClientsModule.register(
      names.map((name) => ({ name, transport: Transport.GRPC as const, options: { package: `kerf.${name}`, protoPath: protoOf(name), loader, url: urlOf(name), channelOptions: channelOptions(name) } })),
    );
    return { module: PeersModule, global: true, imports: [clients], providers: [Peers], exports: [Peers] };
  }
}
