import { Controller, Get, type MessageEvent, Query, Sse } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { catchError, defer, map, merge, type Observable, retry, share, throwError, timer } from 'rxjs';
import { z } from 'zod';
import { days, search } from '../common/fields.js';
import { inCall, nobody } from '../common/context.js';
import { Peers } from '../common/peers.js';
import { can } from '../core/access.js';
import type { User } from '../gen/kerf/identity.js';
import type { FloorEvent } from '../gen/kerf/production.js';
import { Me, Need, Public } from './access.js';

const Period = z.object({ days });
const Words = z.object({ q: search });

/** Keeps what worked, and names what didn't answer, so one silent service never empties the whole page. */
export async function gather<T extends Record<string, Promise<unknown> | null>>(parts: T) {
  const missing: string[] = [];
  const entries = await Promise.all(
    Object.entries(parts).map(async ([name, part]) => {
      try {
        return [name, await part] as const;
      } catch {
        missing.push(name);
        return [name, null] as const;
      }
    }),
  );
  return { ...(Object.fromEntries(entries) as { [K in keyof T]: Awaited<T[K]> | null }), missing };
}

@Controller()
export class OverviewController {
  /** One stream from production, shared by all open browsers. When it breaks we connect again. */
  private readonly floor: Observable<FloorEvent> = defer(() => inCall(nobody('Gateway'), () => this.peers.watchFloor())).pipe(
    catchError((e: unknown) => throwError(() => e)),
    retry({ delay: (_, n) => timer(Math.min(1000 * n, 10_000)), resetOnSuccess: true }),
    share(),
  );
  constructor(private readonly peers: Peers) {}

  @ApiTags('Overview') @ApiOperation({ summary: 'The front page', description: 'Asks four services at once. "missing" names those that did not answer.' })
  @Get('home') home(@Me() me: User) {
    const { production, supply, sales, agents } = this.peers;
    return gather({
      production: production.getSummary({}),
      floor: can(me.role, 'floor') ? production.getFloor({}) : null,
      supply: can(me.role, 'inventory') ? supply.getSummary({}) : null,
      sales: can(me.role, 'sales') || can(me.role, 'finance') || can(me.role, 'analytics') ? sales.getSummary({}) : null,
      agents: can(me.role, 'agents') ? agents.listSuggestions({ status: 'PENDING', agent: '' }) : null,
    });
  }
  @ApiTags('Overview') @ApiOperation({ summary: 'The figures of the analytics page' })
  @Need('analytics') @Get('analytics') analytics(@Query({ schema: Period }) q: z.infer<typeof Period>) {
    return gather({ production: this.peers.production.getAnalytics(q), supply: this.peers.supply.getAnalytics(q), sales: this.peers.sales.getAnalytics(q) });
  }
  @ApiTags('Overview') @ApiOperation({ summary: 'Search everywhere you may look' })
  @Get('search') async search(@Me() me: User, @Query({ schema: Words }) { q }: z.infer<typeof Words>) {
    if (q.length < 2) return { hits: [] };
    const found = await gather({
      production: can(me.role, 'production') ? this.peers.production.search({ text: q }) : null,
      sales: can(me.role, 'sales') ? this.peers.sales.search({ text: q }) : null,
      supply: can(me.role, 'inventory') ? this.peers.supply.search({ text: q }) : null,
    });
    const hits = [found.production, found.sales, found.supply].flatMap((r) => r?.hits ?? []);
    return { hits: hits.filter((h) => (h.kind !== 'purchase-order' || can(me.role, 'purchasing')) && (h.kind !== 'invoice' || can(me.role, 'finance'))) };
  }
  @ApiTags('Overview') @ApiOperation({ summary: 'What happens on the floor, as it happens', description: 'Server-sent events. Behind it is a gRPC stream.' })
  @Need('floor') @Sse('live') live(): Observable<MessageEvent> {
    return merge(this.floor.pipe(map((event) => ({ type: 'floor', data: event }))), timer(0, 25_000).pipe(map(() => ({ type: 'beat', data: '' }))));
  }
  @ApiTags('Overview') @ApiOperation({ summary: 'Is the gateway up' })
  @Public() @Get('health') health() {
    return { ok: true };
  }
}
