import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { DataSource, In, MoreThan, Not } from 'typeorm';
import { call, inCall, nobody } from '../common/context.js';
import { iso, isoOr } from '../common/database.js';
import { log } from '../common/outbox.js';
import { Peers } from '../common/peers.js';
import { clash, isCallError, isDown, missing, wrong } from '../common/problem.js';
import { today, zone } from '../common/zone.js';
import { AGENTS, type AgentKind } from '../core/access.js';
import { usd } from '../core/money.js';
import { fixedId } from '../core/random.js';
import { DAY, HOUR, MINUTE } from '../core/time.js';
import { SUPPLIERS } from '../demo/company.js';
import { sample, supplierId } from '../demo/plan.js';
import type * as pb from '../gen/kerf/agents.js';
import type { Id } from '../gen/kerf/common.js';
import { Agent, Suggestion } from './entities.js';
import { type Action, buyer, type Draft, estimator, maintenance, quality, scheduler } from './rules.js';

/** These two spend money or change what customers pay, so they have a limit. */
const CAPPED = new Set<AgentKind>(['BUYER', 'ESTIMATOR']);
const show = (s: Suggestion): pb.Suggestion => ({ id: s.id, agent: s.agent, title: s.title, reason: s.reason, effect: s.effect, facts: s.facts, status: s.status, createdAt: iso(s.createdAt), decidedAt: isoOr(s.decidedAt), decidedBy: s.decidedBy, note: s.note, target: s.target, amount: s.amount, automatic: s.automatic });
/** Said no? Then this stays quiet for a week. */
const QUIET = 7 * DAY;

@Injectable()
export class AgentsService implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Agents');
  private timers: NodeJS.Timeout[] = [];
  private looking: Promise<void> | null = null;
  constructor(
    private readonly db: DataSource,
    private readonly peers: Peers,
  ) {}

  async onModuleInit() {
    await this.db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(1)');
      if (await tx.count(Agent)) return;
      await tx.insert(Agent, AGENTS.map((kind) => ({ kind, limit: kind === 'BUYER' ? 500_00 : 0 })));
      if (!process.env.DEMO_PASSWORD) return;
      // What people decided in the last weeks, taken from the orders that were really sent.
      const s = sample(new Date());
      const past = s.purchases.filter((p) => p.status === 'RECEIVED').slice(-9);
      await tx.insert(Suggestion, past.map((p, i) => {
        const [supplier] = SUPPLIERS[p.supplier];
        const amount = p.lines.reduce((t, l) => t + Math.round(l.qty * l.price), 0);
        const no = i % 4 === 2;
        return {
          id: fixedId(`suggestion:${i}`), key: `old:${p.id}`, agent: 'BUYER' as const, title: `Order ${p.lines.length === 1 ? 'one item' : `${p.lines.length} items`} from ${supplier}`, reason: 'Stock fell below the reorder point.', effect: `Sends a purchase order for ${usd(amount)} to ${supplier}.`,
          facts: p.lines.map((l) => ({ label: s.items.find((x) => x.id === l.itemId)?.name ?? '', value: String(l.qty) })), action: { type: 'purchase' as const, supplierId: supplierId(p.supplier), lines: [] }, target: `suppliers/${supplierId(p.supplier)}`, amount,
          status: no ? ('REJECTED' as const) : ('DONE' as const), createdAt: new Date(p.created - 3 * HOUR), decidedAt: new Date(p.created), decidedBy: 'Priya Raman', note: no ? 'I called them and ordered by phone' : p.number,
        };
      }));
    });
  }

  onApplicationBootstrap() {
    const minutes = Number(process.env.AGENT_INTERVAL_MINUTES ?? 10);
    if (!minutes) return;
    const round = () => void inCall(nobody(), () => this.look()).catch((e: unknown) => this.logger.warn(`Could not look: ${String(e)}`));
    this.timers = [setTimeout(round, 12_000), setInterval(round, minutes * MINUTE)];
  }
  onApplicationShutdown() {
    this.timers.forEach((t) => clearTimeout(t));
  }

  /** What each agent needs to know. They work on their own: when one can't see, the others still can. */
  private async draft(kind: AgentKind): Promise<Draft[]> {
    const { production, supply, sales } = this.peers;
    switch (kind) {
      case 'BUYER':
        return buyer((await supply.listItems({ q: '', kind: '', level: 'LOW', page: 0 })).items);
      case 'SCHEDULER': {
        const [{ orders }, plan] = await Promise.all([production.listWorkOrders({ q: '', status: 'OPEN', page: 0 }), production.getSchedule({ from: today(), days: 21 })]);
        return scheduler(orders, plan.operations, plan.centers, Date.now(), zone());
      }
      case 'QUALITY': {
        const [open, done, { ncrs }] = await Promise.all([production.listWorkOrders({ q: '', status: 'OPEN', page: 0 }), production.listWorkOrders({ q: '', status: 'DONE', page: 0 }), production.listNcrs({ status: '' })]);
        return quality([...open.orders, ...done.orders], ncrs);
      }
      case 'MAINTENANCE': {
        const { centers } = await production.getFloor({});
        return maintenance(await Promise.all(centers.map((c) => production.getWorkCenter({ id: c.id }))), Date.now());
      }
      case 'ESTIMATOR': {
        const [{ jobs }, { products }] = await Promise.all([production.getCosts({ days: 90 }), sales.listProducts({})]);
        return estimator(jobs, products);
      }
    }
  }

  async look(): Promise<pb.SuggestionList> {
    this.looking ??= this.round().finally(() => (this.looking = null));
    await this.looking;
    return this.listSuggestions({ status: 'PENDING', agent: '' });
  }

  private async round() {
    const agents = await this.db.manager.findBy(Agent, { enabled: true });
    await Promise.all(
      agents.map(async (agent) => {
        try {
          const drafts = await this.draft(agent.kind);
          const fresh = await this.keep(agent, drafts);
          if (agent.automatic) for (const s of fresh) if (!CAPPED.has(agent.kind) || (s.amount ?? 0) <= agent.limit) await inCall(nobody(), () => this.decide({ id: s.id, approve: true, reason: '' }, true));
        } catch (error) {
          this.logger.warn(`${agent.kind} could not look: ${isCallError(error) ? error.details : String(error)}`);
        }
      }),
    );
  }

  /** Saves what is new, refreshes what is still true, and withdraws the rest. */
  private async keep(agent: Agent, drafts: Draft[]) {
    return this.db.transaction(async (tx) => {
      await tx.findOne(Agent, { where: { kind: agent.kind }, lock: { mode: 'pessimistic_write' } });
      const open = await tx.findBy(Suggestion, { agent: agent.kind, status: 'PENDING' });
      const quiet = await tx.findBy(Suggestion, { agent: agent.kind, status: In(['REJECTED', 'DONE', 'FAILED']), decidedAt: MoreThan(new Date(Date.now() - QUIET)) });
      const fresh: Suggestion[] = [];
      for (const d of drafts) {
        const same = open.find((s) => s.key === d.key);
        const fields = { ...d, amount: d.amount ?? null };
        if (same) await tx.update(Suggestion, { id: same.id, status: 'PENDING' }, fields as never);
        else if (!quiet.some((s) => s.key === d.key)) fresh.push(await tx.save(tx.create(Suggestion, fields as never) as unknown as Suggestion));
      }
      const gone = open.filter((s) => !drafts.some((d) => d.key === s.key));
      if (gone.length) await tx.update(Suggestion, { id: In(gone.map((s) => s.id)), status: 'PENDING' }, { status: 'EXPIRED', decidedAt: new Date(), note: 'No longer needed' });
      await tx.update(Agent, agent.kind, { lastLook: new Date() });
      return fresh;
    });
  }

  async listSuggestions({ status, agent }: pb.SuggestionQuery): Promise<pb.SuggestionList> {
    const pending = status === 'PENDING';
    const rows = await this.db.manager.find(Suggestion, { where: { status: pending ? 'PENDING' : Not('PENDING' as const), ...(agent && { agent: agent as AgentKind }) }, order: pending ? { createdAt: 'DESC' } : { decidedAt: 'DESC' }, take: 60 });
    return { suggestions: rows.map(show) };
  }
  async getSuggestion({ id }: Id): Promise<pb.Suggestion> {
    const s = await this.db.manager.findOneBy(Suggestion, { id });
    if (!s) throw missing('suggestion');
    return show(s);
  }

  /** Does it through the same service, and with the same checks, as when a person does it by hand. */
  private async act(id: string, a: Action): Promise<string> {
    const { production, supply, sales } = this.peers;
    switch (a.type) {
      case 'purchase': return (await supply.createPurchaseOrder({ supplierId: a.supplierId, lines: a.lines, send: true, key: id })).number;
      case 'move': return `Now on ${(await production.moveOperation({ id: a.operationId, centerId: a.centerId, start: a.start })).centerName}`;
      case 'ncr': return (await production.openNcr({ workOrderId: a.workOrderId, title: a.title, detail: a.detail, qty: a.qty, severity: a.severity })).number;
      case 'ticket': return (await production.openTicket({ centerId: a.centerId, title: a.title, detail: a.detail, severity: a.severity, key: id })).number;
      case 'price': return `Now ${usd((await sales.setPrice({ sku: a.sku, name: '', price: a.price })).price)}`;
    }
  }

  async decide({ id, approve, reason }: pb.DecideRequest, automatic = false): Promise<pb.Suggestion> {
    await this.db.transaction(async (tx) => {
      const s = await tx.findOne(Suggestion, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!s) throw missing('suggestion');
      if (s.status !== 'PENDING') throw clash('Somebody decided this already.');
      const who = automatic ? 'Automatic' : call().actor;
      const decided = { decidedAt: new Date(), decidedBy: who, automatic };
      if (!approve) {
        await tx.update(Suggestion, id, { ...decided, status: 'REJECTED', note: reason });
        await log(tx, 'agents', 'Rejected a suggestion', `${s.title}${reason ? `: ${reason}` : ''}`, 'agents');
        return;
      }
      try {
        const note = await inCall({ ...call(), agent: s.agent }, () => this.act(id, s.action));
        await tx.update(Suggestion, id, { ...decided, status: 'DONE', note });
        await inCall({ ...call(), agent: s.agent }, () => log(tx, 'agents', automatic ? 'Acted within its limit' : 'Approved a suggestion', s.title, 'agents'));
      } catch (error) {
        // When a service is away the suggestion stays, so it can be approved again later.
        if (!isCallError(error) || isDown(error)) throw error;
        await tx.update(Suggestion, id, { ...decided, status: 'FAILED', note: error.details });
      }
    });
    return this.getSuggestion({ id });
  }

  private async showAgent(a: Agent): Promise<pb.Agent> {
    const count = (status: Suggestion['status']) => this.db.manager.countBy(Suggestion, { agent: a.kind, status });
    const [pending, approved, rejected] = await Promise.all([count('PENDING'), count('DONE'), count('REJECTED')]);
    return { kind: a.kind, enabled: a.enabled, automatic: a.automatic, limit: a.limit, pending, approved, rejected, lastLook: isoOr(a.lastLook) };
  }
  async listAgents(): Promise<pb.AgentList> {
    const rows = await this.db.manager.find(Agent);
    return { agents: await Promise.all(AGENTS.flatMap((k) => rows.filter((a) => a.kind === k)).map((a) => this.showAgent(a))) };
  }
  async saveAgent(q: pb.SaveAgentRequest): Promise<pb.Agent> {
    const kind = q.kind as AgentKind;
    if (q.limit < 0) throw wrong('Enter zero or more.', 'limit');
    await this.db.transaction(async (tx) => {
      const { affected } = await tx.update(Agent, kind, { enabled: q.enabled, automatic: q.automatic, limit: q.limit });
      if (!affected) throw missing('agent');
      if (!q.enabled) await tx.update(Suggestion, { agent: kind, status: 'PENDING' }, { status: 'EXPIRED', decidedAt: new Date(), note: 'The agent was switched off' });
      await log(tx, 'agents', `Changed the ${kind.toLowerCase()} agent`, q.enabled ? (q.automatic ? `acts alone up to ${usd(q.limit)}` : 'asks every time') : 'switched off', 'agents');
    });
    return this.showAgent(await this.db.manager.findOneByOrFail(Agent, { kind }));
  }
}
