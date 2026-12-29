import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { DataSource, type EntityManager, LessThanOrEqual, Not } from 'typeorm';
import { clash, missing, Problem, wrong } from '../common/problem.js';
import { iso } from '../common/views.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { TEMPLATES } from '../core/agents.js';
import { nextRun } from '../core/schedule.js';
import { DAY, dayOf } from '../core/time.js';
import { Agent, Approval, LibraryFile, Run, type User } from '../entities/index.js';
import type { AgentKind, AgentsView, AgentTemplate, AgentView, ApprovalView, RunLine, RunState, RunView, Schedule } from '../views.js';
import { RunnerService } from './runner.service.js';

export type Input = { kind: AgentKind; name: string; about: string; instructions: string; schedule: Schedule; askFirst: boolean; active: boolean; fileId: string | null; threshold: number | null };
/** Minutes a person needs for the same work. Shown as "saved", and only counted for runs that finished. */
const MINUTES: Record<AgentKind, number> = { INBOX: 25, REPORT: 40, WATCH: 5, TIDY: 15, DIGEST: 20, ASK: 10 };

@Injectable()
export class AgentsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('Agents');
  private timer?: NodeJS.Timeout;
  private readonly busy = new Set<Promise<void>>();
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
    private readonly runner: RunnerService,
  ) {}

  async onApplicationBootstrap() {
    await this.db.getRepository(Run).update({ state: 'RUNNING' }, { state: 'FAILED', summary: 'The server was restarted in the middle of it.', endedAt: new Date() });
    const seconds = Number(process.env.AGENT_TICK_SECONDS ?? 30);
    if (seconds > 0) this.timer = setInterval(() => void this.tick().catch((e: unknown) => this.log.error(e)), seconds * 1000);
  }
  async onApplicationShutdown() {
    clearInterval(this.timer);
    await Promise.allSettled(this.busy);
  }

  /** Starts every agent whose time has come. The update makes sure that each time is used once. */
  async tick(now = new Date()) {
    const workspace = await this.workspace.find();
    if (!workspace) return;
    for (const agent of await this.db.getRepository(Agent).find({ where: { active: true, nextRunAt: LessThanOrEqual(now) }, relations: { owner: true } })) {
      const next = nextRun(agent.schedule, now, workspace.timezone);
      const mine = await this.db.getRepository(Agent).update({ id: agent.id, nextRunAt: agent.nextRunAt! }, { nextRunAt: next });
      if (!mine.affected) continue;
      const { used, limit } = await this.workspace.credits();
      if (used < limit) await this.begin(agent, 'SCHEDULE', 'Schedule').catch((e: unknown) => this.log.warn(e instanceof Error ? e.message : e));
    }
  }
  private async begin(agent: Agent, trigger: Run['trigger'], by: string) {
    const run = await this.db.transaction(async (m) => {
      await m.query('SELECT 1 FROM agent WHERE id = $1 FOR UPDATE', [agent.id]);
      if (await m.existsBy(Run, { agentId: agent.id, state: 'RUNNING' })) throw clash('This agent is working right now.');
      return m.save(m.create(Run, { agentId: agent.id, trigger, by, steps: [] }));
    });
    const work = this.runner.work(agent, run).catch((e: unknown) => this.log.error(e));
    this.busy.add(work);
    void work.finally(() => this.busy.delete(work));
    return run.id;
  }

  templates = (): AgentTemplate[] => Object.values(TEMPLATES);

  async list(id?: string): Promise<AgentsView> {
    const agents = await this.db.getRepository(Agent).find({ where: id ? { id } : {}, relations: { owner: true, file: true }, order: { createdAt: 'ASC' } });
    const { timezone: tz } = await this.workspace.get();
    const now = Date.now();
    const [counts, days, last, numbers, waiting, limits] = await Promise.all([
      this.db.query<{ id: string; n: number; done: number }[]>("SELECT agent_id AS id, count(*)::int AS n, count(*) FILTER (WHERE state = 'DONE')::int AS done FROM run WHERE started_at > now() - interval '30 days' GROUP BY 1"),
      this.db.query<{ id: string; day: string; n: number }[]>("SELECT agent_id AS id, to_char(started_at AT TIME ZONE $1, 'YYYY-MM-DD') AS day, count(*)::int AS n FROM run WHERE started_at > now() - interval '15 days' GROUP BY 1, 2", [tz]),
      this.db.getRepository(Run).createQueryBuilder('r').distinctOn(['r.agentId']).orderBy('r.agentId').addOrderBy('r.id', 'DESC').getMany(),
      this.db.query<{ n: number; ended: number; done: number; ms: number }[]>("SELECT count(*)::int AS n, count(*) FILTER (WHERE state IN ('DONE', 'FAILED'))::int AS ended, count(*) FILTER (WHERE state = 'DONE')::int AS done, coalesce(avg(ms) FILTER (WHERE state = 'DONE'), 0)::float AS ms FROM run WHERE started_at > now() - interval '30 days'"),
      this.db.getRepository(Approval).countBy({ state: 'WAITING' }),
      this.workspace.limits(),
    ]);
    const list = Array.from({ length: 14 }, (_, i) => dayOf(new Date(now - (13 - i) * DAY), tz));
    const lines = await this.lines(last);
    const view = (a: Agent): AgentView => {
      const c = counts.find((x) => x.id === a.id) ?? { n: 0, done: 0 };
      return { id: a.id, kind: a.kind, name: a.name, about: a.about, instructions: a.instructions, tools: TEMPLATES[a.kind].tools, schedule: a.schedule, askFirst: a.askFirst, active: a.active, nextRunAt: a.nextRunAt && iso(a.nextRunAt), owner: a.owner.name, file: a.file && { id: a.file.id, name: a.file.name }, threshold: a.threshold, last: lines.find((l) => l.agentId === a.id) ?? null, runs: c.n, done: c.done, minutes: c.done * MINUTES[a.kind], days: list.map((d) => days.find((x) => x.id === a.id && x.day === d)?.n ?? 0) };
    };
    const [n] = numbers;
    return { agents: agents.map(view), numbers: { runs: n.n, success: n.ended ? n.done / n.ended : 1, ms: Math.round(n.ms), waiting }, limit: limits.agents };
  }
  async get(id: string) {
    const [agent] = (await this.list(id)).agents;
    if (!agent) throw missing('agent');
    return agent;
  }

  private async lines(runs: Run[]): Promise<RunLine[]> {
    if (!runs.length) return [];
    const [agents, waiting] = await Promise.all([this.db.getRepository(Agent).find(), this.db.query<{ id: number; n: number }[]>("SELECT run_id AS id, count(*)::int AS n FROM approval WHERE state = 'WAITING' GROUP BY 1")]);
    return runs.map((r) => {
      const agent = agents.find((a) => a.id === r.agentId)!;
      const ready = r.steps.filter((s) => s.state === 'DONE').length;
      return { id: r.id, agentId: r.agentId, agent: agent.name, kind: agent.kind, state: r.state, trigger: r.trigger, by: r.by, summary: r.summary, step: ready, steps: r.steps.length, waiting: waiting.find((w) => w.id === r.id)?.n ?? 0, startedAt: iso(r.startedAt), endedAt: r.endedAt && iso(r.endedAt), ms: r.ms, credits: r.credits };
    });
  }
  async runs(filter: { agentId?: string; state?: RunState }): Promise<RunLine[]> {
    return this.lines(await this.db.getRepository(Run).find({ where: { ...(filter.agentId && { agentId: filter.agentId }), ...(filter.state && { state: filter.state }) }, order: { id: 'DESC' }, take: 60 }));
  }
  async run(id: number): Promise<RunView> {
    const run = await this.db.getRepository(Run).findOneBy({ id });
    if (!run) throw missing('run');
    const [[line], approvals, doc] = await Promise.all([this.lines([run]), this.approvals({ runId: id }), run.docId ? this.db.query<{ id: string; title: string }[]>('SELECT id, title FROM doc WHERE id = $1', [run.docId]) : []]);
    return { ...line, list: run.steps, approvals, doc: doc[0] ?? null };
  }
  async approvals(where: { runId?: number; state?: Approval['state'] }): Promise<ApprovalView[]> {
    const list = await this.db.getRepository(Approval).find({ where, relations: { run: { agent: true } }, order: { at: 'DESC', id: 'ASC' }, take: 100 });
    return list.map((a) => ({ id: a.id, runId: a.runId, agentId: a.run.agentId, agent: a.run.agent.name, kind: a.kind, title: a.title, why: a.why, to: a.payload.to, subject: a.payload.subject, body: a.payload.body, from: a.payload.from, ...(a.kind !== 'SEND_MAIL' && { subject: a.payload.name }), at: iso(a.at), state: a.state, decidedBy: a.decidedBy, decidedAt: a.decidedAt && iso(a.decidedAt) }));
  }

  private async check(input: Partial<Input> & { kind: AgentKind }) {
    if (input.fileId) {
      const file = await this.db.getRepository(LibraryFile).findOneBy({ id: input.fileId });
      if (!file) throw wrong('Pick a file from the list.', 'fileId');
      if (TEMPLATES[input.kind].needsFile && file.kind !== 'SHEET') throw wrong('This agent reads a table. Pick a CSV file.', 'fileId');
    } else if (TEMPLATES[input.kind].needsFile) throw wrong('Pick the table it should read.', 'fileId');
    if (input.kind === 'ASK' && !input.instructions?.trim()) throw wrong('Write down what it should ask.', 'instructions');
  }
  private async needRoom(except?: string) {
    const { agents } = await this.workspace.limits();
    if ((await this.db.getRepository(Agent).countBy({ active: true, ...(except && { id: Not(except) }) })) >= agents) throw clash(`Your limits allow ${agents} active agents. Pause one, or choose bigger limits.`);
  }
  private async next(input: { schedule: Schedule; active: boolean }) {
    return input.active ? nextRun(input.schedule, new Date(), (await this.workspace.get()).timezone) : null;
  }
  async add(me: User, input: Input) {
    await this.check(input);
    if (input.active) await this.needRoom();
    const agent = await this.db.getRepository(Agent).save(this.db.getRepository(Agent).create({ ...input, about: input.about || TEMPLATES[input.kind].about, ownerId: me.id, nextRunAt: await this.next(input) }));
    await this.workspace.log(me.name, 'Made an agent', input.name);
    return { id: agent.id };
  }
  private async own(me: User, id: string) {
    const agent = await this.db.getRepository(Agent).findOne({ where: { id }, relations: { owner: true } });
    if (!agent) throw missing('agent');
    if (agent.ownerId !== me.id && me.role !== 'ADMIN') throw new Problem(403, `This agent belongs to ${agent.owner.name}. Only they or an admin can change it.`);
    return agent;
  }
  async change(me: User, id: string, change: Partial<Omit<Input, 'kind'>>) {
    const agent = await this.own(me, id);
    const next = { ...agent, ...change };
    await this.check(next);
    if (change.active && !agent.active) await this.needRoom(id);
    await this.db.getRepository(Agent).update({ id }, { ...change, ...((change.schedule || change.active !== undefined) && { nextRunAt: await this.next(next) }) } as never);
    if (change.active !== undefined && change.active !== agent.active) await this.workspace.log(me.name, change.active ? 'Turned an agent on' : 'Paused an agent', agent.name);
    return { ok: true };
  }
  async remove(me: User, id: string) {
    const agent = await this.own(me, id);
    await this.db.getRepository(Agent).delete({ id });
    await this.workspace.log(me.name, 'Deleted an agent', agent.name);
    return { ok: true };
  }
  async start(me: User, id: string) {
    const agent = await this.db.getRepository(Agent).findOne({ where: { id }, relations: { owner: true } });
    if (!agent) throw missing('agent');
    // The digest reads private chats, so only their owner starts it.
    if (agent.kind === 'DIGEST' && agent.ownerId !== me.id) throw new Problem(403, `Only ${agent.owner.name} can start this one. It reads their chats.`);
    await this.workspace.needCredits();
    return { id: await this.begin(agent, 'MANUAL', me.name) };
  }
  async stop(me: User, id: number) {
    await this.db.transaction(async (m) => {
      const run = await m.findOneBy(Run, { id });
      if (!run) throw missing('run');
      const done = await m.update(Run, [{ id, state: 'RUNNING' }, { id, state: 'WAITING' }], { state: 'STOPPED', endedAt: new Date(), summary: run.summary || `Stopped by ${me.name}` });
      if (!done.affected) throw clash('This run is already over.');
      await m.update(Approval, { runId: id, state: 'WAITING' }, { state: 'SKIPPED', decidedBy: me.name, decidedAt: new Date() });
      await this.workspace.log(me.name, 'Stopped a run', `Run ${id}`, m);
    });
    return { ok: true };
  }

  /** A person says yes, maybe with other words, or no. */
  async decide(me: User, id: string, yes: boolean, edit: { subject?: string; body?: string }) {
    return this.db.transaction(async (m) => {
      const approval = await m.findOne(Approval, { where: { id }, relations: { run: { agent: true } } });
      if (!approval) throw missing('question');
      const payload = { ...approval.payload, ...(approval.kind === 'SEND_MAIL' && edit) };
      const mine = await m.update(Approval, { id, state: 'WAITING' }, { state: yes ? 'APPROVED' : 'SKIPPED', payload: payload as never, decidedBy: me.name, decidedAt: new Date() });
      if (!mine.affected) throw clash(`${approval.decidedBy ?? 'Someone'} already decided this.`);
      if (yes) await this.apply(m, me, approval, payload);
      // One answer after the other, so that the last one closes the run.
      await m.query('SELECT 1 FROM run WHERE id = $1 FOR UPDATE', [approval.runId]);
      const left = await m.countBy(Approval, { runId: approval.runId, state: 'WAITING' });
      if (!left) {
        const run = await m.findOneByOrFail(Run, { id: approval.runId });
        const all = await m.findBy(Approval, { runId: run.id });
        const n = all.filter((a) => a.state === 'APPROVED').length;
        await m.update(Run, { id: run.id, state: 'WAITING' }, { state: 'DONE', endedAt: new Date(), summary: `${run.summary}. ${n} of ${all.length} approved`, steps: run.steps.map((s) => (s.state === 'WAITING' ? { ...s, state: 'DONE' as const } : s)) });
      }
      return { left };
    });
  }
  private async apply(m: EntityManager, me: User, a: Approval, p: Approval['payload']) {
    if (a.kind === 'SEND_MAIL') await this.runner.send(m, me.name, p);
    if (a.kind === 'RENAME_FILE') await m.update(LibraryFile, { id: p.fileId }, { name: p.name, updatedAt: new Date() });
    if (a.kind === 'DELETE_FILE') {
      if (await m.existsBy(Agent, { fileId: p.fileId })) throw clash('An agent reads this file. Give it another file first.');
      await m.delete(LibraryFile, { id: p.fileId });
    }
    await this.workspace.log(me.name, a.kind === 'SEND_MAIL' ? 'Approved an answer' : 'Approved a change', `${a.title} (${a.run.agent.name})`, m);
  }
}
