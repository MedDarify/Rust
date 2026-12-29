import { credentials, makeGenericClientConstructor } from '@grpc/grpc-js';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { service as health } from 'grpc-health-check';
import { observing } from '../common/observe.js';
import { Peers } from '../common/peers.js';
import { NAMES, type ServiceName, urlOf } from '../common/services.js';

type Check = (request: { service: string }, options: { deadline: number }, done: (error: Error | null, answer?: { status: string | number }) => void) => void;
const Health = makeGenericClientConstructor(health as never, 'Health');
const DOES: Record<ServiceName, string> = {
  identity: 'People, sign-in and the activity log',
  production: 'Machines, work orders, quality and maintenance',
  supply: 'Stock, lots, suppliers and purchase orders',
  sales: 'Customers, quotes, orders and invoices',
  agents: 'Suggestions and questions',
};

/** Asks every service for its health with the standard gRPC health check. */
@Injectable()
export class StatusService implements OnApplicationShutdown {
  private readonly clients = NAMES.map((name) => ({ name, client: new Health(urlOf(name), credentials.createInsecure()) }));
  private readonly started = Date.now();
  constructor(private readonly peers: Peers) {}
  onApplicationShutdown() {
    this.clients.forEach(({ client }) => client.close());
  }

  private check(client: (typeof this.clients)[number]['client']) {
    const from = performance.now();
    return new Promise<{ ok: boolean; ms: number }>((resolve) => {
      const check = (client as unknown as { check: Check }).check.bind(client);
      check({ service: '' }, { deadline: Date.now() + 1500 }, (error, answer) => resolve({ ok: !error && (answer?.status === 'SERVING' || answer?.status === 1), ms: performance.now() - from }));
    });
  }
  async all() {
    const services = await Promise.all(
      this.clients.map(async ({ name, client }) => {
        const { ok, ms } = await this.check(client);
        const s = this.peers.stats[name];
        return { name, does: DOES[name], address: urlOf(name), ok, ms: Math.round(ms * 10) / 10, calls: s?.calls ?? 0, failed: s?.failed ?? 0, average: s?.calls ? Math.round((s.ms / s.calls) * 10) / 10 : 0 };
      }),
    );
    return { since: new Date(this.started).toISOString(), services, links: { docs: '/api/docs', traces: process.env.JAEGER_URL ?? null, observe: observing() } };
  }
}
