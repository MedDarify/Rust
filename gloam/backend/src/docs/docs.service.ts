import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { clash, missing, Problem, wrong } from '../common/problem.js';
import { docLine, iso } from '../common/views.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { block, toMarkdown } from '../core/drafts.js';
import { creditsFor } from '../core/plans.js';
import { prefsOf } from '../core/prefs.js';
import { MINUTE } from '../core/time.js';
import { EngineService } from '../engine/engine.service.js';
import { Doc, DocVersion, Project, type User } from '../entities/index.js';
import type { DocBlock, DocLine, DocView, Suggestion, VersionView } from '../views.js';

type Input = { title: string; blocks: DocBlock[]; projectId?: string | null; chatId?: string | null };

/** Documents are for everyone in the workspace, and everyone can write in them. */
@Injectable()
export class DocsService {
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
    private readonly engine: EngineService,
  ) {}

  async list(q: string, projectId?: string): Promise<DocLine[]> {
    const query = this.db.getRepository(Doc).createQueryBuilder('d').leftJoinAndSelect('d.owner', 'o').leftJoinAndSelect('d.project', 'p').orderBy('d.updatedAt', 'DESC').addOrderBy('d.id').take(200);
    if (q) query.andWhere('d.title ILIKE :q', { q });
    if (projectId) query.andWhere('d.projectId = :projectId', { projectId });
    return (await query.getMany()).map(docLine);
  }
  private async one(id: string, m: EntityManager = this.db.manager) {
    const doc = await m.findOne(Doc, { where: { id }, relations: { owner: true, project: true } });
    if (!doc) throw missing('document');
    return doc;
  }
  async get(id: string): Promise<DocView> {
    const doc = await this.one(id);
    return { ...docLine(doc), blocks: doc.blocks, version: doc.version, chatId: doc.chatId };
  }
  private async checkProject(projectId: string | null | undefined) {
    if (projectId && !(await this.db.getRepository(Project).existsBy({ id: projectId }))) throw wrong('Pick a project from the list.', 'projectId');
  }

  async add(ownerId: string, by: string, input: Input, m: EntityManager = this.db.manager) {
    await this.checkProject(input.projectId);
    const blocks = input.blocks.length ? input.blocks : [block('title', input.title), block('text', '')];
    const doc = await m.save(m.create(Doc, { title: input.title, blocks, projectId: input.projectId ?? null, chatId: input.chatId ?? null, ownerId }));
    await m.insert(DocVersion, { docId: doc.id, version: 1, title: doc.title, blocks, by, note: 'First version' });
    return { id: doc.id };
  }

  /** Changes made within ten minutes by one person are one version. */
  private async write(m: EntityManager, me: User, doc: Doc, next: { title?: string; blocks?: DocBlock[] }, note = '') {
    const version = doc.version + 1;
    const now = new Date();
    const title = next.title ?? doc.title;
    const blocks = next.blocks ?? doc.blocks;
    await m.update(Doc, { id: doc.id }, { title, blocks, version, updatedAt: now });
    const last = await m.findOne(DocVersion, { where: { docId: doc.id }, order: { version: 'DESC' } });
    const same = !note && last && !last.note && last.by === me.name && now.getTime() - last.at.getTime() < 10 * MINUTE;
    if (same) await m.update(DocVersion, { id: last.id }, { version, title, blocks });
    else await m.insert(DocVersion, { docId: doc.id, version, title, blocks, by: me.name, note });
    return { version };
  }
  async change(me: User, id: string, { version, projectId, ...next }: { version: number; title?: string; blocks?: DocBlock[]; projectId?: string | null }) {
    await this.checkProject(projectId);
    return this.db.transaction(async (m) => {
      await m.query('SELECT 1 FROM doc WHERE id = $1 FOR UPDATE', [id]);
      const doc = await this.one(id, m);
      if (projectId !== undefined) await m.update(Doc, { id }, { projectId });
      if (next.title === undefined && next.blocks === undefined) return { version: doc.version };
      if (doc.version !== version) throw clash('Someone else changed this document in the meantime. Load it again to see their version.');
      return this.write(m, me, doc, next);
    });
  }
  async versions(id: string): Promise<VersionView[]> {
    await this.one(id);
    return (await this.db.getRepository(DocVersion).find({ where: { docId: id }, order: { version: 'DESC' }, take: 50 })).map((v) => ({ version: v.version, title: v.title, by: v.by, note: v.note, at: iso(v.at) }));
  }
  async restore(me: User, id: string, version: number) {
    return this.db.transaction(async (m) => {
      await m.query('SELECT 1 FROM doc WHERE id = $1 FOR UPDATE', [id]);
      const doc = await this.one(id, m);
      const old = await m.findOneBy(DocVersion, { docId: id, version });
      if (!old) throw missing('version');
      return this.write(m, me, doc, { title: old.title, blocks: old.blocks }, `Went back to version ${version}`);
    });
  }
  async remove(me: User, id: string) {
    const doc = await this.one(id);
    if (doc.ownerId !== me.id && me.role !== 'ADMIN') throw new Problem(403, `This document belongs to ${doc.owner.name}. Only they or an admin can delete it.`);
    await this.db.getRepository(Doc).delete({ id });
    await this.workspace.log(me.name, 'Deleted a document', doc.title);
    return { ok: true };
  }
  async markdown(id: string) {
    const doc = await this.one(id);
    return { name: `${doc.title.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'document'}.md`, text: `${toMarkdown(doc.blocks.filter((b) => b.text))}\n` };
  }

  /** A proposal. Nothing changes until the person accepts it. */
  async suggest(me: User, id: string, wish: string, ids: string[], model?: string): Promise<Suggestion> {
    const doc = await this.one(id);
    await this.workspace.needCredits();
    try {
      const { model: by, tokensIn, tokensOut, ...suggestion } = await this.engine.change(this.engine.pick(model || prefsOf(me.prefs).model), doc.blocks, ids, wish);
      await this.workspace.spend(me.id, 'DOC', by, creditsFor(by, tokensIn, tokensOut), id);
      return suggestion;
    } catch (error) {
      throw new Problem(502, this.engine.problem(error));
    }
  }
}
