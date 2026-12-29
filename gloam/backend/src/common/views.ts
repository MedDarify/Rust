import type { SelectQueryBuilder } from 'typeorm';
import { Chat, Doc, LibraryFile, type Message, type User } from '../entities/index.js';
import type { ChatLine, DocLine, FileRef, FileView, MessageView, Parts, Person } from '../views.js';

/** Rows of the database as the browser gets them. */
export const iso = (d: Date) => d.toISOString();
export const NO_PARTS: Parts = { steps: [], blocks: [], sources: [], next: [] };

export const personView = (u: User): Person => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, createdAt: iso(u.createdAt) });
const projectRef = (p: { id: string; name: string } | null) => (p ? { id: p.id, name: p.name } : null);

export const fileView = (f: LibraryFile): FileView => ({ id: f.id, name: f.name, kind: f.kind, mime: f.mime, size: f.size, note: f.note, starred: f.starred, readable: f.readable, recipe: f.recipe, project: projectRef(f.project), owner: f.owner.name, updatedAt: iso(f.updatedAt), createdAt: iso(f.createdAt) });
export const docLine = (d: Doc): DocLine => {
  const todo = d.blocks.filter((b) => b.type === 'todo');
  return { id: d.id, title: d.title, about: d.blocks.find((b) => b.type === 'text')?.text.slice(0, 160) ?? '', project: projectRef(d.project), owner: d.owner.name, updatedAt: iso(d.updatedAt), todo: { done: todo.filter((b) => b.done).length, all: todo.length } };
};
export const messageView = (m: Message, files: Map<string, FileRef>): MessageView => ({ id: m.id, role: m.role, text: m.text, parts: { ...NO_PARTS, ...m.parts }, files: m.fileIds.flatMap((id) => files.get(id) ?? []), model: m.model, tokens: m.tokens, credits: m.credits, ms: m.ms, feedback: m.feedback, state: m.state, at: iso(m.at) });

/** Chats with the first words of their last answer. */
export async function chatLines(query: SelectQueryBuilder<Chat>): Promise<ChatLine[]> {
  const { entities, raw } = await query
    .leftJoinAndSelect('c.project', 'p')
    .addSelect((s) => s.select('left(m.text, 200)').from('message', 'm').where("m.chat_id = c.id AND m.speaker = 'assistant'").orderBy('m.seq', 'DESC').limit(1), 'last')
    .getRawAndEntities<{ last: string | null }>();
  return entities.map((c, i) => ({ id: c.id, title: c.title, pinned: c.pinned, shared: !!c.shareToken, project: projectRef(c.project), last: (raw[i].last ?? '').replace(/\*\*|^- /gm, '').replace(/\s+/g, ' ').slice(0, 140), updatedAt: iso(c.updatedAt) }));
}
