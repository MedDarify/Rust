import { HttpException, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { DataSource, type EntityManager, In } from 'typeorm';
import { BillingService } from '../billing/billing.service.js';
import { AuditService, type Who } from '../common/audit.service.js';
import { ClockService } from '../common/clock.service.js';
import { clash, missing, Problem } from '../common/problem.js';
import * as core from '../core/agents.js';
import { percent } from '../core/money.js';
import { AGENT_AREA, can } from '../core/permissions.js';
import { DAY, MINUTE } from '../core/time.js';
import { Agent, type AgentKind, Suggestion, type User } from '../entities/index.js';
import { BedsService } from '../flow/beds.service.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { StaffService } from '../staff/staff.service.js';

const PAGE = 20;

@Injectable()
export class AgentsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Agents');
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly schedule: ScheduleService,
    private readonly billing: BillingService,
    private readonly staff: StaffService,
    private readonly beds: BedsService,
  ) {}

  onApplicationBootstrap() {
    const minutes = Number(process.env.AGENT_INTERVAL_MINUTES ?? 15);
    if (!(minutes > 0)) return;
    const tick = () => this.run().catch((error) => this.logger.error(error));
    this.timer = setInterval(() => void tick(), minutes * MINUTE);
    void tick();
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  private async noShowRate() {
    const { now } = await this.clock.today();
    const [r] = await this.db.query<{ missed: number; all: number }[]>(`SELECT count(*) FILTER (WHERE status = 'NO_SHOW')::int AS missed, count(*)::int AS "all" FROM appointments WHERE starts_at > $1 AND starts_at < $2 AND status <> 'CANCELLED'`, [new Date(now.getTime() - 30 * DAY), now]);
    return percent(r.missed, r.all);
  }

  /** What one agent would suggest right now. `no` holds the keys people turned down. */
  private async think(kind: AgentKind, limit: number, no: string[]): Promise<core.Draft[]> {
    const { now, tz } = await this.clock.today();
    const refused = (start: string) => no.some((key) => key.startsWith(start));
    switch (kind) {
      case 'SCHEDULING': {
        const { waiting, doctors } = await this.schedule.openWork(limit);
        return core.scheduling(waiting.filter((w) => !refused(`book:${w.id}`)).map((w) => ({ ...w, urgent: w.priority === 'URGENT', since: w.createdAt })), doctors, limit, now, tz);
      }
      case 'REMINDERS': {
        const { unconfirmed } = await this.schedule.openWork(1);
        return core.reminders(unconfirmed.map((a) => ({ id: a.id, patient: a.patient.name, startsAt: a.startsAt, department: a.department.name })), limit, await this.noShowRate(), now, tz);
      }
      case 'CLAIMS': {
        const { denied, history } = await this.billing.openWork();
        return core.claims(denied.filter((c) => !refused(`appeal:${c.id}`)), history, limit, now, tz);
      }
      case 'BILLING':
        return core.billing((await this.billing.openWork()).drafts, limit, now, tz);
      case 'WORKFORCE': {
        const { slots, wards, nurses } = await this.staff.openWork();
        return core.workforce(slots.filter((s) => !refused(`shift:${s.unitId}:${s.startsAt.toISOString()}`)), wards, nurses, limit, now, tz);
      }
      case 'BEDS':
        return core.beds(await this.beds.wards(), limit, now);
    }
  }

  /** Lets the agents look again. Old suggestions that no longer fit expire. */
  async run(kinds: AgentKind[] = core.AGENT_KINDS) {
    if (!(await this.clock.find())) return { found: 0 };
    const agents = await this.db.getRepository(Agent).findBy({ kind: In(kinds), on: true });
    let found = 0;
    for (const agent of agents) {
      const refused = await this.db.getRepository(Suggestion).find({ where: { agent: agent.kind, status: 'DISMISSED' }, select: { key: true }, order: { decidedAt: 'DESC' }, take: 500 });
      const drafts = await this.think(agent.kind, agent.limit, refused.map((r) => r.key));
      found += await this.db.transaction((m) => this.keep(m, agent.kind, drafts));
    }
    return { found };
  }

  private async keep(m: EntityManager, kind: AgentKind, drafts: core.Draft[]) {
    await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`agent:${kind}`]);
    const known = await m.find(Suggestion, { where: [{ agent: kind, status: 'WAITING' }, ...(drafts.length ? [{ key: In(drafts.map((d) => d.key)) }] : [])] });
    const gone = known.filter((k) => k.status === 'WAITING' && !drafts.some((d) => d.key === k.key));
    if (gone.length) await m.update(Suggestion, { id: In(gone.map((g) => g.id)) }, { status: 'EXPIRED', decidedAt: new Date(), reason: 'It no longer fits.' });
    let added = 0;
    for (const { decideBy, costCents, ...d } of drafts) {
      const old = known.find((k) => k.key === d.key);
      const values = { ...d, decideBy: decideBy ?? null, costCents: costCents ?? null };
      if (!old) {
        await m.save(m.create(Suggestion, values));
        added++;
      } else if (old.status === 'WAITING' || old.status === 'EXPIRED') await m.save(m.create(Suggestion, { ...values, id: old.id, status: 'WAITING', decidedAt: null, reason: null }));
    }
    await m.update(Agent, { kind }, { lastRunAt: new Date() });
    return added;
  }

  async list(user: User, filter: { show: 'waiting' | 'done'; agent?: AgentKind; page: number }) {
    const waiting = filter.show === 'waiting';
    const [rows, total] = await this.db.getRepository(Suggestion).findAndCount({
      where: { status: waiting ? 'WAITING' : In(['APPROVED', 'DISMISSED', 'EXPIRED']), ...(filter.agent && { agent: filter.agent }) },
      order: waiting ? { decideBy: { direction: 'ASC', nulls: 'LAST' }, createdAt: 'ASC' } : { decidedAt: 'DESC' },
      take: PAGE,
      skip: filter.page * PAGE,
    });
    return { suggestions: rows.map((s) => this.view(user, s)), total, page: filter.page, pages: Math.ceil(total / PAGE) };
  }

  private view(user: User, s: Suggestion) {
    return { id: s.id, agent: s.agent, title: s.title, summary: s.summary, status: s.status, costCents: s.costCents, decideBy: s.decideBy, decidedBy: s.decidedBy, decidedAt: s.decidedAt, reason: s.reason, createdAt: s.createdAt, mine: can(user.role, AGENT_AREA[s.agent], 'edit') };
  }

  async one(user: User, id: string) {
    const s = await this.db.getRepository(Suggestion).findOneBy({ id });
    if (!s) throw missing('suggestion');
    const [past] = await this.db.query<{ all: number; approved: number; dismissed: number }[]>(`SELECT count(*)::int AS "all", count(*) FILTER (WHERE status = 'APPROVED')::int AS approved, count(*) FILTER (WHERE status = 'DISMISSED')::int AS dismissed FROM suggestions WHERE agent = $1 AND id <> $2 AND status IN ('APPROVED', 'DISMISSED')`, [s.agent, id]);
    return { ...this.view(user, s), body: s.body, past };
  }

  private async apply(m: EntityManager, who: Who, s: Suggestion, text: string | undefined) {
    const a = s.action;
    switch (a.type) {
      case 'book':
        await this.schedule.bookFromWaitlist(m, who, a.waitlistId, a.doctorId, new Date(a.startsAt));
        return;
      case 'remind':
        await this.schedule.remind(m, who, a.appointmentIds, text ?? s.body.draft ?? '');
        return;
      case 'appeal':
        return this.billing.appeal(m, who, a.claimId, text ?? a.text);
      case 'submit':
        await this.billing.submit(m, who, a.claimIds);
        return;
      case 'shift':
        return this.staff.addShift(m, who, { staffId: a.staffId, unitId: a.unitId, startsAt: new Date(a.startsAt), endsAt: new Date(a.endsAt) });
      case 'clean':
        return this.beds.cleanFirst(m, who, a.bedId);
    }
  }

  private async open(m: EntityManager, user: User, id: string) {
    const s = await m.findOne(Suggestion, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!s) throw missing('suggestion');
    if (!can(user.role, AGENT_AREA[s.agent], 'edit')) throw new Problem(403, 'Your role can read this suggestion but not decide on it.');
    if (s.status !== 'WAITING') throw clash(s.status === 'EXPIRED' ? 'This suggestion has expired.' : `${s.decidedBy} already decided on this.`);
    return s;
  }

  /** Does what the suggestion says, with the same checks as when a person does it by hand. */
  async approve(user: User, id: string, text: string | undefined) {
    let started = false;
    try {
      await this.db.transaction(async (m) => {
        const s = await this.open(m, user, id);
        started = true;
        await this.apply(m, { name: user.name, agent: s.agent }, s, text);
        await m.update(Suggestion, { id }, { status: 'APPROVED', decidedBy: user.name, decidedAt: new Date() });
      });
    } catch (error) {
      if (!started || !(error instanceof HttpException)) throw error;
      // Things changed since the agent looked. Nothing was done, and the suggestion is closed.
      const why = (error.getResponse() as { message: string }).message;
      await this.db.getRepository(Suggestion).update({ id, status: 'WAITING' }, { status: 'EXPIRED', decidedAt: new Date(), reason: why });
      throw clash(`Nothing was changed. ${why}`);
    }
    return { ok: true };
  }

  async dismiss(user: User, id: string, reason: string) {
    await this.db.transaction(async (m) => {
      const s = await this.open(m, user, id);
      await m.update(Suggestion, { id }, { status: 'DISMISSED', decidedBy: user.name, decidedAt: new Date(), reason });
      await this.audit.log(m, { name: user.name, agent: s.agent }, 'agents', 'Dismissed a suggestion', `${s.title}: ${reason}`, id);
    });
    return { ok: true };
  }

  async agents() {
    const [agents, stats] = await Promise.all([
      this.db.getRepository(Agent).find(),
      this.db.query<{ agent: AgentKind; waiting: number; approved: number; dismissed: number }[]>(`SELECT agent, count(*) FILTER (WHERE status = 'WAITING')::int AS waiting, count(*) FILTER (WHERE status = 'APPROVED' AND decided_at > now() - interval '30 days')::int AS approved, count(*) FILTER (WHERE status = 'DISMISSED' AND decided_at > now() - interval '30 days')::int AS dismissed FROM suggestions GROUP BY 1`),
    ]);
    return core.AGENT_KINDS.flatMap((kind) => {
      const agent = agents.find((a) => a.kind === kind);
      if (!agent) return [];
      const s = stats.find((x) => x.agent === kind) ?? { waiting: 0, approved: 0, dismissed: 0 };
      return [{ kind, on: agent.on, limit: agent.limit, lastRunAt: agent.lastRunAt, name: core.AGENTS[kind].name, about: core.AGENTS[kind].about, rule: core.AGENTS[kind].limit, area: AGENT_AREA[kind], waiting: s.waiting, approved: s.approved, dismissed: s.dismissed }];
    });
  }

  async change(user: User, kind: AgentKind, change: { on?: boolean; limit?: number }) {
    const { name, limit: rule } = core.AGENTS[kind];
    if (change.limit !== undefined && (change.limit < rule.min || change.limit > rule.max)) throw new Problem(422, `Use ${rule.min} to ${rule.max}.`, 'limit');
    await this.db.transaction(async (m) => {
      await m.update(Agent, { kind }, change);
      if (change.on === false) await m.update(Suggestion, { agent: kind, status: 'WAITING' }, { status: 'EXPIRED', decidedAt: new Date(), reason: 'The agent was switched off.' });
      await this.audit.log(m, user, 'agents', 'Changed an agent', change.on === undefined ? `${name}: ${rule.label.toLowerCase()} is now ${change.limit}` : `${name} is ${change.on ? 'on' : 'off'}`);
    });
    if (change.on !== false) await this.run([kind]);
    return { ok: true };
  }
}
