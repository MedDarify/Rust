import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { clash, missing, Problem, wrong } from '../common/problem.js';
import { fileView } from '../common/views.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { change, four } from '../core/pictures.js';
import { LOCAL } from '../core/plans.js';
import { readTable } from '../core/table.js';
import { titleOf } from '../core/text.js';
import { Agent, LibraryFile, Message, Project, type User } from '../entities/index.js';
import type { FileDetail, FileKind, FileList, FileView, Recipe, SheetView } from '../views.js';
import { cleanName, look } from './files.js';

const PAGE = 24;
const ROWS = 50;
export type Filter = { q: string; kind?: FileKind; projectId?: string; starred: boolean; sort: 'new' | 'name' | 'size'; page: number };

@Injectable()
export class LibraryService {
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
  ) {}
  private get files() {
    return this.db.getRepository(LibraryFile);
  }
  private async one(id: string) {
    const file = await this.files.findOne({ where: { id }, relations: { owner: true, project: true } });
    if (!file) throw missing('file');
    return file;
  }
  async storage() {
    const row = await this.files.createQueryBuilder('f').select('coalesce(sum(f.size), 0)::float', 'n').getRawOne<{ n: number }>();
    return { used: row?.n ?? 0, limit: (await this.workspace.limits()).storageMb * 1024 * 1024 };
  }

  async list(f: Filter): Promise<FileList> {
    const query = this.files.createQueryBuilder('f').leftJoinAndSelect('f.owner', 'o').leftJoinAndSelect('f.project', 'p').skip(f.page * PAGE).take(PAGE);
    if (f.q) query.andWhere('f.name ILIKE :q', { q: f.q });
    if (f.kind) query.andWhere('f.kind = :kind', { kind: f.kind });
    if (f.projectId) query.andWhere('f.projectId = :projectId', { projectId: f.projectId });
    if (f.starred) query.andWhere('f.starred');
    const [by, way] = ({ new: ['f.updatedAt', 'DESC'], name: ['f.name', 'ASC'], size: ['f.size', 'DESC'] } as const)[f.sort];
    query.orderBy(by, way).addOrderBy('f.id');
    const [[files, total], groups, storage] = await Promise.all([query.getManyAndCount(), this.files.createQueryBuilder('f').select('f.kind', 'kind').addSelect('count(*)::int', 'n').groupBy('f.kind').getRawMany<{ kind: FileKind; n: number }>(), this.storage()]);
    const counts = { SHEET: 0, DOC: 0, CODE: 0, IMAGE: 0, OTHER: 0, ...Object.fromEntries(groups.map((g) => [g.kind, g.n])) };
    return { files: files.map(fileView), total, page: f.page, pages: Math.max(1, Math.ceil(total / PAGE)), ...storage, counts };
  }

  async detail(me: User, id: string): Promise<FileDetail> {
    const file = await this.one(id);
    const [withText, used] = await Promise.all([
      this.files.findOne({ where: { id }, select: { id: true, text: true } }),
      // Only the person's own chats: titles of others are private.
      this.db.getRepository(Message).createQueryBuilder('m').innerJoin('m.chat', 'c').select('c.id', 'id').addSelect('c.title', 'title').where(':id = ANY(m.fileIds)', { id }).andWhere('c.userId = :me', { me: me.id }).groupBy('c.id').addGroupBy('c.title').limit(10).getRawMany<{ id: string; title: string }>(),
    ]);
    return { ...fileView(file), text: file.kind === 'SHEET' ? null : (withText?.text?.slice(0, 200_000) ?? null), usedIn: used };
  }
  async table(id: string, page: number): Promise<SheetView> {
    const file = await this.files.findOne({ where: { id }, select: { id: true, text: true } });
    const table = file?.text ? readTable(file.text) : null;
    if (!table) throw missing('table');
    return { columns: table.columns, rows: table.rows.slice(page * ROWS, (page + 1) * ROWS), total: table.rows.length, page, pages: Math.max(1, Math.ceil(table.rows.length / ROWS)) };
  }
  async bytes(id: string) {
    const file = await this.files.createQueryBuilder('f').addSelect(['f.data', 'f.text']).where('f.id = :id', { id }).getOne();
    if (!file || file.recipe) throw missing('file');
    return { name: file.name, mime: file.mime, image: file.kind === 'IMAGE', data: file.data ?? Buffer.from(file.text ?? '', 'utf8') };
  }

  private async checkProject(projectId: string | null | undefined) {
    if (projectId && !(await this.db.getRepository(Project).existsBy({ id: projectId }))) throw wrong('Pick a project from the list.', 'projectId');
  }

  async upload(me: User, uploads: { name: string; data: Buffer }[], projectId: string | null): Promise<FileView[]> {
    if (!uploads.length) throw wrong('Pick at least one file.', 'files');
    await this.checkProject(projectId);
    const { used, limit } = await this.storage();
    if (used + uploads.reduce((n, u) => n + u.data.length, 0) > limit) throw new Problem(413, 'There is not enough space for this. Delete some files, or choose bigger limits.');
    const empty = uploads.find((u) => !u.data.length);
    if (empty) throw wrong(`${cleanName(empty.name)} is empty.`, 'files');
    const made = await this.db.transaction(async (m) => {
      const ids: string[] = [];
      for (const u of uploads) {
        const name = cleanName(u.name);
        const { text, ...seen } = look(name, u.data);
        // Text is kept once, as text. Everything else is kept as bytes.
        const row = await m.save(m.create(LibraryFile, { name, ...seen, text: text?.replaceAll('\0', '') ?? null, data: text === null ? u.data : null, readable: text !== null, size: u.data.length, projectId, ownerId: me.id }));
        ids.push(row.id);
      }
      await this.workspace.log(me.name, uploads.length === 1 ? 'Added a file' : `Added ${uploads.length} files`, uploads.map((u) => cleanName(u.name)).join(', ').slice(0, 300), m);
      return ids;
    });
    const files = await this.files.find({ where: { id: In(made) }, relations: { owner: true, project: true } });
    return made.flatMap((id) => files.filter((f) => f.id === id).map(fileView));
  }

  async change(me: User, id: string, change: { name?: string; starred?: boolean; projectId?: string | null }): Promise<FileView> {
    const before = await this.one(id);
    await this.checkProject(change.projectId);
    const name = change.name && cleanName(change.name);
    await this.files.update({ id }, { ...change, ...(name && { name }), ...(change.starred === undefined && { updatedAt: new Date() }) });
    if (name && name !== before.name) await this.workspace.log(me.name, 'Renamed a file', `${before.name} is now ${name}`);
    return fileView(await this.one(id));
  }
  async remove(me: User, ids: string[]) {
    await this.db.transaction(async (m) => {
      const files = await m.find(LibraryFile, { where: { id: In(ids) }, relations: { owner: true } });
      if (files.length !== new Set(ids).size) throw missing('file');
      const other = files.find((f) => f.ownerId !== me.id);
      if (other && me.role !== 'ADMIN') throw new Problem(403, `${other.name} belongs to ${other.owner.name}. Only they or an admin can delete it.`);
      const agent = await m.findOne(Agent, { where: { fileId: In(ids) }, relations: { file: true } });
      if (agent) throw clash(`The agent "${agent.name}" reads ${agent.file?.name}. Give it another file first.`);
      await m.delete(LibraryFile, { id: In(ids) });
      await this.workspace.log(me.name, files.length === 1 ? 'Deleted a file' : `Deleted ${files.length} files`, files.map((f) => f.name).join(', ').slice(0, 300), m);
    });
    return { ok: true };
  }

  /** Four pictures from words. Nothing is saved until the person keeps one. */
  async draw(me: User, prompt: string, seed: number, wish: { form?: Recipe['form']; ratio?: Recipe['ratio'] }): Promise<Recipe[]> {
    await this.workspace.needCredits();
    const recipes = four(prompt, seed, wish);
    await this.workspace.spend(me.id, 'IMAGE', LOCAL, 2, null);
    return recipes;
  }
  async edit(me: User, recipe: Recipe, wish: string): Promise<Recipe> {
    const next = change(recipe, wish);
    if (!next) throw wrong('Say what to change, like "darker", "warmer", "softer", "more blue" or "add one".', 'wish');
    await this.workspace.needCredits();
    await this.workspace.spend(me.id, 'IMAGE', LOCAL, 1, null);
    return next;
  }
  async keep(me: User, recipe: Recipe, projectId: string | null): Promise<FileView> {
    await this.checkProject(projectId);
    const row = await this.files.save(this.files.create({ name: `${titleOf(recipe.prompt, 60)}.png`, kind: 'IMAGE', mime: 'image/png', size: 0, recipe, note: `Drawn here, ${recipe.ratio}`, projectId, ownerId: me.id }));
    return fileView(await this.one(row.id));
  }
}
