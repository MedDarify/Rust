import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { missing, Problem, wrong } from '../common/problem.js';
import { chatLines, iso, messageView, NO_PARTS } from '../common/views.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { creditsFor } from '../core/plans.js';
import { prefsOf } from '../core/prefs.js';
import { newToken } from '../core/secrets.js';
import { titleOf } from '../core/text.js';
import { EngineService } from '../engine/engine.service.js';
import type { Ask, Outcome, ReadFile } from '../engine/types.js';
import { Chat, LibraryFile, Mail, Memory, Message, Project, User } from '../entities/index.js';
import type { ChatLine, ChatView, FileRef, MessageView, Parts, Piece, SharedChat } from '../views.js';

export type Question = { text: string; fileIds: string[]; model?: string; think: boolean; library: boolean; voice: boolean; projectId?: string | null };
type Send = (piece: Piece) => void;
/** Most text an engine gets to see at once. */
const MOST_FILES = 200;

@Injectable()
export class ChatsService {
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
    private readonly engine: EngineService,
  ) {}
  private get chats() {
    return this.db.getRepository(Chat);
  }

  list(me: User, q: string, projectId?: string, limit = 100): Promise<ChatLine[]> {
    const query = this.chats.createQueryBuilder('c').where('c.userId = :me', { me: me.id }).orderBy('c.updatedAt', 'DESC').addOrderBy('c.id').limit(limit);
    if (projectId) query.andWhere('c.projectId = :projectId', { projectId });
    if (q) query.andWhere('(c.title ILIKE :q OR EXISTS (SELECT 1 FROM message x WHERE x.chat_id = c.id AND x.text ILIKE :q))', { q });
    return chatLines(query);
  }
  private async mine(me: User, id: string) {
    const chat = await this.chats.findOne({ where: { id, userId: me.id }, relations: { project: true } });
    if (!chat) throw missing('chat');
    return chat;
  }
  private async views(messages: Message[]): Promise<MessageView[]> {
    const ids = [...new Set(messages.flatMap((m) => m.fileIds))];
    const files = ids.length ? await this.db.getRepository(LibraryFile).findBy({ id: In(ids) }) : [];
    const refs = new Map(files.map((f): [string, FileRef] => [f.id, { id: f.id, name: f.name, note: f.note }]));
    return messages.map((m) => messageView(m, refs));
  }
  private messages = (chatId: string) => this.db.getRepository(Message).find({ where: { chatId }, order: { seq: 'ASC' } });

  async get(me: User, id: string): Promise<ChatView> {
    const chat = await this.mine(me, id);
    const messages = await this.views(await this.messages(id));
    return { id, title: chat.title, pinned: chat.pinned, shared: !!chat.shareToken, project: chat.project && { id: chat.project.id, name: chat.project.name }, last: '', updatedAt: iso(chat.updatedAt), model: chat.model, mine: true, owner: me.name, shareToken: chat.shareToken, messages };
  }
  async change(me: User, id: string, change: { title?: string; pinned?: boolean; projectId?: string | null }) {
    await this.mine(me, id);
    if (change.projectId && !(await this.db.getRepository(Project).existsBy({ id: change.projectId }))) throw wrong('Pick a project from the list.', 'projectId');
    await this.chats.update({ id }, change);
    return { ok: true };
  }
  async remove(me: User, id: string) {
    await this.mine(me, id);
    await this.chats.delete({ id });
    return { ok: true };
  }
  /** Turning a link off and on again makes a new one, so an old link stays dead. */
  async share(me: User, id: string, on: boolean) {
    const chat = await this.mine(me, id);
    const shareToken = on ? (chat.shareToken ?? newToken()) : null;
    await this.chats.update({ id }, { shareToken });
    if (on !== !!chat.shareToken) await this.workspace.log(me.name, on ? 'Shared a chat by link' : 'Stopped sharing a chat', chat.title);
    return { token: shareToken };
  }
  async shared(token: string): Promise<SharedChat> {
    const chat = await this.chats.findOne({ where: { shareToken: token }, relations: { user: true } });
    if (!chat) throw missing('chat');
    const messages = await this.views(await this.messages(chat.id));
    return { title: chat.title, owner: chat.user.name, workspace: (await this.workspace.get()).name, updatedAt: iso(chat.updatedAt), messages: messages.map((m) => ({ ...m, credits: 0, tokens: 0, feedback: 0 })) };
  }
  async rate(me: User, id: string, feedback: number) {
    const message = await this.db.getRepository(Message).findOne({ where: { id, role: 'assistant', chat: { userId: me.id } }, relations: { chat: true } });
    if (!message) throw missing('answer');
    await this.db.getRepository(Message).update({ id }, { feedback });
    return { ok: true };
  }
  async markdown(me: User, id: string) {
    const chat = await this.mine(me, id);
    const list = await this.messages(id);
    const tables = (m: Message) => m.parts.blocks.flatMap((b) => (b.type === 'table' ? [`\n\n| ${b.head.join(' | ')} |\n|${b.head.map(() => ' --- |').join('')}\n${b.rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`] : b.type === 'chart' ? [`\n\n${b.title}\n\n${b.rows.map((r) => `- ${r.key}: ${r.value}${r.other === undefined ? '' : ` (${b.names[1]}: ${r.other})`}`).join('\n')}`] : []));
    return { name: `${chat.title.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'chat'}.md`, text: `# ${chat.title}\n\n${list.map((m) => `**${m.role === 'user' ? me.name : 'Gloam'}**\n\n${m.text}${tables(m).join('')}${m.parts.sources.length ? `\n\nFrom: ${m.parts.sources.map((s) => s.name).join(', ')}` : ''}`).join('\n\n---\n\n')}\n` };
  }

  /** Everything an engine may see for this person, in one object. */
  async askOf(me: User, question: string, from: { fileIds: string[]; library: boolean; think: boolean; projectId: string | null; history?: Ask['history']; last?: Ask['last'] }): Promise<Ask> {
    const files = this.db.getRepository(LibraryFile);
    const read = async (query: ReturnType<typeof files.createQueryBuilder>): Promise<ReadFile[]> => (await query.addSelect('f.text').andWhere('f.readable').getMany()).map((f) => ({ id: f.id, name: f.name, kind: f.kind, text: f.text ?? '' }));
    const [attached, library, memories, letters, project, { today }, w] = await Promise.all([
      from.fileIds.length ? read(files.createQueryBuilder('f').where('f.id IN (:...ids)', { ids: from.fileIds })) : [],
      // Files of the chat's own project come first.
      from.library ? read(files.createQueryBuilder('f').where('true').orderBy('(f.project_id IS NOT DISTINCT FROM :p)', 'DESC').addOrderBy('f.updated_at', 'DESC').setParameter('p', from.projectId).limit(MOST_FILES)) : [],
      this.db.getRepository(Memory).find({ where: { userId: me.id }, order: { at: 'ASC' } }),
      from.library ? this.db.getRepository(Mail).createQueryBuilder('m').where("m.box = 'IN' AND m.label = 'REPLY' AND m.by IS NULL").orderBy('m.at', 'DESC').limit(30).getMany() : [],
      from.projectId ? this.db.getRepository(Project).findOneBy({ id: from.projectId }) : null,
      this.workspace.month(),
      this.workspace.get(),
    ]);
    const prefs = prefsOf(me.prefs);
    return { question, history: from.history ?? [], attached, library, letters: letters.map((l) => ({ id: l.id, name: l.name, subject: l.subject, body: l.body, urgent: l.urgent })), last: from.last ?? null, prefs, memories: prefs.useMemory ? memories.map((m) => m.text) : [], me: me.name, workspace: w.name, today, project: project && { name: project.name, instructions: project.instructions }, think: from.think };
  }

  /** Checks everything that can go wrong before the first line is sent, so that it is an ordinary error. */
  async prepare(me: User, chatId: string | null, q: Question) {
    await this.workspace.needCredits();
    if (q.fileIds.length && (await this.db.getRepository(LibraryFile).countBy({ id: In(q.fileIds) })) !== new Set(q.fileIds).size) throw wrong('One of the files does not exist any more. Remove it and try again.', 'fileIds');
    if (!chatId && q.projectId && !(await this.db.getRepository(Project).existsBy({ id: q.projectId }))) throw wrong('Pick a project from the list.', 'projectId');
    const chat = chatId ? await this.mine(me, chatId) : await this.chats.save(this.chats.create({ userId: me.id, title: titleOf(q.text), projectId: q.projectId ?? null }));
    const model = this.engine.pick(q.model || chat.model || prefsOf(me.prefs).model);
    const question = await this.add(chat.id, { role: 'user', text: q.text, fileIds: q.fileIds });
    await this.chats.update({ id: chat.id }, { model, updatedAt: new Date() });
    return { chat, model, question };
  }
  /** The last answer goes, and its question is asked again. */
  async prepareAgain(me: User, chatId: string, model?: string) {
    await this.workspace.needCredits();
    const chat = await this.mine(me, chatId);
    const messages = this.db.getRepository(Message);
    const list = await this.messages(chatId);
    const question = list.findLast((m) => m.role === 'user');
    if (!question) throw new Problem(409, 'There is no question in this chat yet.');
    await messages.delete({ id: In(list.filter((m) => m.seq > question.seq).map((m) => m.id)) });
    return { chat, question, model: this.engine.pick(model || chat.model || prefsOf(me.prefs).model) };
  }

  /** The next number is taken inside one statement, so two questions at once cannot get the same one. */
  private async add(chatId: string, message: Partial<Message>) {
    return this.db.transaction(async (m) => {
      await m.query('SELECT 1 FROM chat WHERE id = $1 FOR UPDATE', [chatId]);
      const { n } = (await m.createQueryBuilder(Message, 'x').select('coalesce(max(x.seq), 0) + 1', 'n').where('x.chatId = :chatId', { chatId }).getRawOne<{ n: number }>())!;
      return m.save(m.create(Message, { ...message, chatId, seq: Number(n) }));
    });
  }

  /** Asks the engine and passes every piece on. What was written is kept, also when the person stops it. */
  async run(me: User, { chat, model, question }: { chat: Chat; model: string; question: Message }, q: Pick<Question, 'think' | 'library' | 'voice'>, signal: AbortSignal, send: Send) {
    const began = Date.now();
    const parts: Parts = { ...NO_PARTS, steps: [], blocks: [] };
    let text = '';
    let outcome: Outcome | undefined;
    let state: Message['state'] = 'DONE';
    let problem: string | undefined;
    send({ type: 'start', chatId: chat.id, question: (await this.views([question]))[0] });
    try {
      const before = (await this.messages(chat.id)).filter((m) => m.seq < question.seq);
      const ask = await this.askOf(me, question.text, {
        fileIds: [...new Set([...before.flatMap((m) => m.fileIds), ...question.fileIds])], library: q.library, think: q.think, projectId: chat.projectId, last: chat.lastQuery,
        history: before.filter((m) => m.text).slice(-30).map((m) => ({ role: m.role, text: m.text })),
      });
      for await (const piece of this.engine.answer(model, ask, signal)) {
        if (piece.type === 'outcome') outcome = piece.outcome;
        else {
          if (piece.type === 'text') text += piece.text;
          else if (piece.type === 'step') parts.steps.push(piece.step);
          else parts.blocks.push(piece.block);
          send(piece);
        }
      }
      if (outcome?.stopped === 'long') text += `${text ? '\n\n' : ''}The answer got too long and stops here. Ask for the rest, or for a shorter version.`;
      if (outcome?.stopped === 'declined') text += `${text ? '\n\n' : ''}Claude did not want to answer this. Try to ask in another way.`;
    } catch (error) {
      if (!signal.aborted) {
        problem = this.engine.problem(error);
        state = 'FAILED';
      }
    }
    if (signal.aborted) state = 'STOPPED';
    if (state === 'FAILED' && !text) text = problem ?? '';
    parts.sources = outcome?.sources ?? [];
    parts.next = outcome?.next ?? [];
    const answeredBy = outcome?.model ?? model;
    const credits = state === 'FAILED' ? 0 : creditsFor(answeredBy, outcome?.tokensIn ?? 0, outcome?.tokensOut ?? Math.ceil(text.length / 4));
    const answer = await this.add(chat.id, { role: 'assistant', text, parts, model: answeredBy, tokens: (outcome?.tokensIn ?? 0) + (outcome?.tokensOut ?? 0), credits, ms: Date.now() - began, state });
    await this.chats.update({ id: chat.id }, { updatedAt: new Date(), ...(outcome?.last && { lastQuery: outcome.last }) });
    if (credits) await this.workspace.spend(me.id, q.voice ? 'VOICE' : 'CHAT', answeredBy, credits, chat.id);
    for (const fact of outcome?.remember ?? []) await this.db.getRepository(Memory).insert({ userId: me.id, text: fact });
    if (problem) send({ type: 'problem', message: problem });
    send({ type: 'end', message: (await this.views([answer]))[0] });
  }
}
