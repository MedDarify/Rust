import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource, type EntityManager, In, MoreThan, Not } from 'typeorm';
import { WorkspaceService } from '../common/workspace.service.js';
import { ChatsService } from '../chats/chats.service.js';
import { behind, betterName, change, report, shapeOf, TEMPLATES } from '../core/agents.js';
import { say, share, spanName } from '../core/ask.js';
import { block, toBlocks } from '../core/drafts.js';
import { creditsFor, LOCAL } from '../core/plans.js';
import { prefsOf } from '../core/prefs.js';
import { readTable } from '../core/table.js';
import { bestSentence, sentences } from '../core/text.js';
import { DAY } from '../core/time.js';
import { reply, sort } from '../core/triage.js';
import { DocsService } from '../docs/docs.service.js';
import { EngineService } from '../engine/engine.service.js';
import { Agent, Approval, Chat, LibraryFile, Mail, Message, type Payload, Run } from '../entities/index.js';
import type { DocBlock, RunItem } from '../views.js';
import { CannotGoOn, Stopped, Working } from './working.js';

type Wish = Pick<Approval, 'kind' | 'title' | 'why'> & { payload: Payload };
type End = { summary: string; asks?: Wish[]; doc?: { title: string; blocks: DocBlock[] }; notice?: string; credits?: number; model?: string };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** So that a person is not buried under questions. */
const MOST_ASKS = 12;

/** What each kind of agent does. A run never waits for the web request that started it. */
@Injectable()
export class RunnerService {
  private readonly log = new Logger('Agents');
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
    private readonly docs: DocsService,
    private readonly chats: ChatsService,
    private readonly engine: EngineService,
  ) {}

  /** Works through the run. Every end is written down, also a bad one. */
  async work(agent: Agent, run: Run) {
    const runs = this.db.getRepository(Run);
    const w = new Working(runs, run, TEMPLATES[agent.kind].steps, TEMPLATES[agent.kind].tools);
    try {
      const end = await this[agent.kind](agent, w);
      await this.db.transaction(async (m) => {
        const asks = end.asks?.slice(0, MOST_ASKS) ?? [];
        const docId = end.doc ? (await this.docs.add(agent.ownerId, agent.name, { ...end.doc }, m)).id : null;
        const credits = end.credits ?? 1;
        const state = asks.length ? 'WAITING' : 'DONE';
        const steps = run.steps.map((s, i) => (asks.length && i === run.steps.length - 1 ? { ...s, state: 'WAITING' as const } : s));
        const saved = await m.update(Run, { id: run.id, state: 'RUNNING' }, { state, steps, summary: end.summary, docId, credits, endedAt: asks.length ? null : new Date() });
        // Stopped in the last moment: then nothing of it counts.
        if (!saved.affected) throw new Stopped();
        if (asks.length) await m.insert(Approval, asks.map((a) => ({ ...a, runId: run.id })) as never);
        await this.workspace.spend(agent.ownerId, 'AGENT', end.model ?? LOCAL, credits, agent.id, m);
        if (asks.length) await this.workspace.notify(null, 'ASK', `${agent.name} needs your OK`, count(asks.length, 'thing') + ' to decide', `/app/runs/${run.id}`, m);
        else if (end.notice ?? end.doc) await this.workspace.notify(agent.ownerId, 'DONE', end.notice ?? `${agent.name} is done`, end.summary, docId ? `/app/documents/${docId}` : `/app/runs/${run.id}`, m);
      });
    } catch (error) {
      if (error instanceof Stopped) return;
      const known = error instanceof CannotGoOn;
      if (!known) this.log.error(error instanceof Error ? error.stack : error);
      const summary = known ? error.message : agent.kind === 'ASK' ? this.engine.problem(error) : 'It stopped because of an error on the server.';
      await runs.update({ id: run.id, state: 'RUNNING' }, { state: 'FAILED', summary, endedAt: new Date() });
      await this.workspace.notify(agent.ownerId, 'FAILED', `${agent.name} could not finish`, summary, `/app/runs/${run.id}`);
    }
  }

  async INBOX(agent: Agent, w: Working): Promise<End> {
    const mails = this.db.getRepository(Mail);
    const fresh = await w.step(async () => {
      // Letters that already wait for a decision, or that somebody said no to, are not brought up again.
      const known = (await this.db.getRepository(Approval).find({ where: { kind: 'SEND_MAIL' }, select: { id: true, payload: true } })).flatMap((a) => a.payload.mailId ?? []);
      const value = await mails.find({ where: { box: 'IN', ...(known.length && { id: Not(In(known)) }) }, order: { at: 'DESC' }, take: 200 });
      const open = value.filter((m) => !m.by && (!m.label || m.label === 'REPLY'));
      return { value: open, tags: [count(open.length, 'letter')] };
    });
    const sorted = await w.step(async () => {
      const value = fresh.map((mail) => ({ mail, ...sort(mail) }));
      await this.db.transaction(async (m) => {
        for (const s of value) await m.update(Mail, { id: s.mail.id }, { label: s.label, urgent: s.urgent });
      });
      const n = (label: string) => value.filter((s) => s.label === label).length;
      return { value, tags: [`${n('REPLY')} to answer`, `${n('FYI')} to know`, `${n('NEWS')} newsletters`] };
    });
    const answers = await w.step(async () => {
      const value = sorted.filter((s) => s.label === 'REPLY').sort((a, b) => Number(b.urgent) - Number(a.urgent)).slice(0, MOST_ASKS).map((s) => ({ ...s, body: reply(s.mail, agent.owner.name) }));
      return { value, items: value.map((a): RunItem => ({ title: a.mail.name, note: a.mail.subject })) };
    });
    return w.step(async () => {
      const ask = answers.filter((a) => agent.askFirst || a.careful);
      const sent = answers.filter((a) => !ask.includes(a));
      await this.db.transaction(async (m) => {
        for (const a of sent) await this.send(m, agent.name, { mailId: a.mail.id, to: a.mail.address, subject: `Re: ${a.mail.subject}`, body: a.body });
      });
      const asks: Wish[] = ask.map((a) => ({ kind: 'SEND_MAIL', title: `Answer to ${a.mail.name}`, why: a.careful ? `It asks first because ${a.careful}.` : `${a.why}. This agent asks before it sends.`, payload: { mailId: a.mail.id, to: a.mail.address, subject: `Re: ${a.mail.subject}`, body: a.body } }));
      const summary = `Sorted ${count(sorted.length, 'letter')}${answers.length ? `, wrote ${count(answers.length, 'answer')}` : ', none needs an answer'}${sent.length ? `, sent ${sent.length}` : ''}`;
      return { value: { asks, summary }, tags: [`${asks.length} to ask`, `${sent.length} sent`] };
    });
  }

  private async sheet(agent: Agent) {
    const file = agent.fileId ? await this.db.getRepository(LibraryFile).createQueryBuilder('f').addSelect('f.text').where('f.id = :id', { id: agent.fileId }).getOne() : null;
    if (!file) throw new CannotGoOn('It has no table to read. Pick one in its settings.');
    const table = file.text ? readTable(file.text) : null;
    if (!table) throw new CannotGoOn(`${file.name} is not a table it can read.`);
    const shape = shapeOf(table);
    if (!shape) throw new CannotGoOn(`${file.name} needs a column with dates and one with numbers.`);
    return { file, table, shape };
  }
  async REPORT(agent: Agent, w: Working): Promise<End> {
    const { file, table, shape } = await w.step(async () => {
      const value = await this.sheet(agent);
      return { value, tags: [value.file.name, count(value.table.rows.length, 'row')] };
    });
    const c = await w.step(async () => {
      const value = change(table, shape);
      return { value, tags: [spanName(shape.month), value.change === null ? 'no month before' : `${value.change < 0 ? '-' : '+'}${share(value.change)}`] };
    });
    await w.step(async () => {
      const value = behind(table, shape, 5);
      return { value, items: value.map((b): RunItem => ({ title: b.name, note: `${share(b.gap)} under target` })), tags: [shape.goal ? `${value.length} under target` : 'no target in this table'] };
    });
    return w.step(async () => {
      const title = `${agent.name}, ${spanName(shape.month)}`;
      const blocks = report(table, shape, file.name, title);
      const unit = table.columns.find((x) => x.name === shape.metric)?.unit ?? 'number';
      return { value: { doc: { title, blocks }, summary: `${say(c.now, unit)} in ${spanName(shape.month)}${c.change === null ? '' : `, ${share(c.change)} ${c.change < 0 ? 'less' : 'more'} than the month before`}`, notice: `${title} is ready` }, tags: [count(blocks.length, 'part')] };
    });
  }
  async WATCH(agent: Agent, w: Working): Promise<End> {
    const { table, shape } = await w.step(async () => {
      const value = await this.sheet(agent);
      if (!value.shape.goal || !value.shape.label) throw new CannotGoOn(`${value.file.name} needs a column called target or budget, and one to group by.`);
      return { value, tags: [value.file.name, spanName(value.shape.month)] };
    });
    const limit = agent.threshold ?? 10;
    const late = await w.step(async () => {
      const value = behind(table, shape, limit);
      return { value, tags: [`limit ${limit}%`], items: value.map((b): RunItem => ({ title: b.name, note: `${share(b.gap)} under target` })) };
    });
    return w.step(async () => ({
      value: late.length ? { summary: `${late.map((b) => `${b.name} is ${share(b.gap)} under target`).join(', ')} in ${spanName(shape.month)}`, notice: `${count(late.length, `${(shape.label ?? 'group').toLowerCase()} is`, `${(shape.label ?? 'group').toLowerCase()}s are`)} behind` } : { summary: `Nothing is more than ${limit}% under target in ${spanName(shape.month)}` },
      tags: [late.length ? 'told the owner' : 'nothing to tell'],
    }));
  }

  async TIDY(_agent: Agent, w: Working): Promise<End> {
    const files = await w.step(async () => {
      const value = await this.db.getRepository(LibraryFile).createQueryBuilder('f').addSelect(['f.text', 'f.data']).where('f.recipe IS NULL').orderBy('f.createdAt', 'ASC').take(1000).getMany();
      return { value, tags: [count(value.length, 'file')] };
    });
    // What a person said no to once is not asked again.
    const past = await this.db.getRepository(Approval).findBy({ kind: In(['DELETE_FILE', 'RENAME_FILE']), state: Not('APPROVED') });
    const asked = (kind: string, id: string) => past.some((a) => a.kind === kind && a.payload.fileId === id);
    const copies = await w.step(async () => {
      const seen = new Map<string, LibraryFile>();
      const value: Wish[] = [];
      for (const f of files) {
        const key = createHash('sha256').update(f.data ?? f.text ?? '').digest('hex');
        const first = seen.get(key);
        if (!first) seen.set(key, f);
        else if (!asked('DELETE_FILE', f.id)) value.push({ kind: 'DELETE_FILE', title: `Delete ${f.name}`, why: `It has exactly the same content as ${first.name}, which is older.`, payload: { fileId: f.id, name: f.name } });
      }
      return { value, items: value.map((v): RunItem => ({ title: v.payload.name ?? '', note: 'Copy' })) };
    });
    const names = await w.step(async () => {
      const taken = new Set(files.map((f) => f.name));
      const value = files.filter((f) => !copies.some((c) => c.payload.fileId === f.id) && !asked('RENAME_FILE', f.id)).flatMap((f): Wish[] => {
        const name = betterName(f.name, f.text);
        if (!name || taken.has(name)) return [];
        taken.add(name);
        return [{ kind: 'RENAME_FILE', title: `Rename ${f.name}`, why: 'The name does not say what is in the file.', payload: { fileId: f.id, from: f.name, name } }];
      });
      return { value, items: value.map((v): RunItem => ({ title: v.payload.from ?? '', note: v.payload.name })) };
    });
    return w.step(async () => ({ value: { asks: [...copies, ...names], summary: copies.length + names.length ? `Found ${count(copies.length, 'copy', 'copies')} and ${count(names.length, 'unclear name')}` : 'The library is tidy' }, tags: [count(copies.length + names.length, 'question')] }));
  }

  async DIGEST(agent: Agent, w: Working): Promise<End> {
    const chats = await w.step(async () => {
      const value = await this.db.getRepository(Chat).find({ where: { userId: agent.ownerId, updatedAt: MoreThan(new Date(Date.now() - 7 * DAY)) }, order: { updatedAt: 'DESC' }, take: 30 });
      return { value, tags: [count(value.length, 'chat')] };
    });
    if (!chats.length) throw new CannotGoOn('There were no chats in the last seven days.');
    const parts = await w.step(async () => {
      const messages = await this.db.getRepository(Message).find({ where: { chatId: In(chats.map((c) => c.id)) }, order: { seq: 'ASC' } });
      const value = chats.map((c) => {
        const own = messages.filter((m) => m.chatId === c.id);
        return { title: c.title, points: own.flatMap((m, i) => (m.role === 'assistant' && m.state === 'DONE' && m.text ? [bestSentence(m.text.replaceAll('**', ''), own[i - 1]?.text ?? '')] : [])).slice(0, 3) };
      }).filter((c) => c.points.length);
      return { value, tags: [count(value.reduce((n, p) => n + p.points.length, 0), 'answer')] };
    });
    return w.step(async () => {
      const { today } = await this.workspace.month();
      const title = `${agent.name}, week to ${spanName(today)}`;
      const blocks = [block('title', title), block('text', `You had ${count(chats.length, 'chat')} in the last seven days. These are the answers in short.`), ...parts.flatMap((p) => [block('heading', p.title), ...p.points.map((t) => block('bullet', t))])];
      return { value: { doc: { title, blocks }, summary: `Summed up ${count(parts.length, 'chat')}`, notice: 'Your chat digest is ready' } };
    });
  }

  async ASK(agent: Agent, w: Working): Promise<End> {
    const question = await w.step(async () => {
      const value = agent.instructions.trim();
      if (!value) throw new CannotGoOn('It has no instructions yet. Write down what it should ask.');
      return { value, tags: [count(value.split(/\s+/).length, 'word')] };
    });
    const model = this.engine.pick(prefsOf(agent.owner.prefs).model);
    const answer = await w.step(async () => {
      const ask = await this.chats.askOf(agent.owner, question, { fileIds: agent.fileId ? [agent.fileId] : [], library: true, think: false, projectId: null });
      const value = { text: '', rows: [] as string[], tokensIn: 0, tokensOut: 0, model, steps: [] as string[] };
      for await (const piece of this.engine.answer(model, ask, AbortSignal.timeout(10 * 60_000))) {
        if (piece.type === 'text') value.text += piece.text;
        if (piece.type === 'step') value.steps.push(piece.step.name);
        if (piece.type === 'block' && (piece.block.type === 'chart' || piece.block.type === 'table')) value.rows.push(...(piece.block.type === 'table' ? piece.block.rows.map((r) => r.join(', ')) : piece.block.rows.map((r) => `${r.key}: ${r.value.toLocaleString('en-US')}`)));
        if (piece.type === 'outcome') Object.assign(value, { tokensIn: piece.outcome.tokensIn, tokensOut: piece.outcome.tokensOut, model: piece.outcome.model });
      }
      return { value, items: value.steps.map((title): RunItem => ({ title })) };
    });
    return w.step(async () => {
      const { today } = await this.workspace.month();
      const title = `${agent.name}, ${spanName(today)}`;
      const blocks = [block('title', title), block('note', question), ...toBlocks(answer.text.replaceAll('**', '')), ...answer.rows.slice(0, 40).map((r) => block('bullet', r))];
      return { value: { doc: { title, blocks }, summary: sentences(answer.text.replaceAll('**', ''))[0]?.slice(0, 200) ?? 'Saved the answer', credits: creditsFor(answer.model, answer.tokensIn, answer.tokensOut), model: answer.model } };
    });
  }

  /** "Sending" puts the letter into the sent box. Nothing leaves this installation. */
  async send(m: EntityManager, by: string, p: Payload) {
    const mail = p.mailId ? await m.findOneBy(Mail, { id: p.mailId }) : null;
    await m.insert(Mail, { box: 'SENT', name: mail?.name ?? p.to ?? '', address: p.to ?? '', subject: p.subject ?? '', body: p.body ?? '', by, read: true });
    if (mail) await m.update(Mail, { id: mail.id }, { by, read: true });
  }
}
