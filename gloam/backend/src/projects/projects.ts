import { Body, Controller, Delete, Get, Injectable, Param, Patch, Post } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Me } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { text, whole } from '../common/fields.js';
import { Check, missing, Uuid } from '../common/problem.js';
import { docLine, fileView, iso } from '../common/views.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { ChatsService } from '../chats/chats.service.js';
import { Chat, Doc, LibraryFile, Project, type User } from '../entities/index.js';
import type { ProjectLine, ProjectView } from '../views.js';

const Input = z.object({ name: text('a name', 60), about: z.string().trim().max(300, 'Keep it under 300 characters.').default(''), instructions: z.string().trim().max(4000, 'Keep it under 4,000 characters.').default(''), hue: whole('a colour', 0, 359).default(30) });
// Defaults would overwrite what was not sent, so a change has none.
const Change = z.object({ name: Input.shape.name, about: Input.shape.about.unwrap(), instructions: Input.shape.instructions.unwrap(), hue: Input.shape.hue.unwrap() }).partial();

/** A project keeps files, documents and chats about one thing together. Its instructions go into every chat. */
@Injectable()
export class ProjectsService {
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
    private readonly chats: ChatsService,
  ) {}

  async list(me: User, id?: string): Promise<ProjectLine[]> {
    const rows = await this.db.query<(Omit<ProjectLine, 'updatedAt'> & { updatedAt: Date })[]>(
      `SELECT p.id, p.name, p.about, p.hue,
              (SELECT count(*)::int FROM chat c WHERE c.project_id = p.id AND c.user_id = $1) AS chats,
              (SELECT count(*)::int FROM library_file f WHERE f.project_id = p.id) AS files,
              (SELECT count(*)::int FROM doc d WHERE d.project_id = p.id) AS docs,
              greatest(p.updated_at, (SELECT max(f.updated_at) FROM library_file f WHERE f.project_id = p.id), (SELECT max(d.updated_at) FROM doc d WHERE d.project_id = p.id)) AS "updatedAt"
         FROM project p WHERE $2::uuid IS NULL OR p.id = $2 ORDER BY "updatedAt" DESC`,
      [me.id, id ?? null],
    );
    return rows.map((r) => ({ ...r, updatedAt: iso(r.updatedAt) }));
  }
  async get(me: User, id: string): Promise<ProjectView> {
    const [line] = await this.list(me, id);
    if (!line) throw missing('project');
    const relations = { owner: true, project: true } as const;
    const [project, chatList, files, docs] = await Promise.all([
      this.db.getRepository(Project).findOneByOrFail({ id }),
      this.chats.list(me, '', id, 50),
      this.db.getRepository(LibraryFile).find({ where: { projectId: id }, relations, order: { updatedAt: 'DESC' }, take: 100 }),
      this.db.getRepository(Doc).find({ where: { projectId: id }, relations, order: { updatedAt: 'DESC' }, take: 100 }),
    ]);
    return { ...line, instructions: project.instructions, chatList, fileList: files.map(fileView), docList: docs.map(docLine) };
  }
  async add(me: User, input: z.infer<typeof Input>) {
    const { id } = await this.db.getRepository(Project).save(this.db.getRepository(Project).create(input));
    await this.workspace.log(me.name, 'Started a project', input.name);
    return { id };
  }
  async change(id: string, change: z.infer<typeof Change>) {
    const done = await this.db.getRepository(Project).update({ id }, { ...change, updatedAt: new Date() });
    if (!done.affected) throw missing('project');
    return { ok: true };
  }
  /** Only the folder goes. What was in it stays in the library. */
  async remove(me: User, id: string) {
    await this.db.transaction(async (m) => {
      const project = await m.findOneBy(Project, { id });
      if (!project) throw missing('project');
      for (const entity of [Chat, LibraryFile, Doc]) await m.update(entity, { projectId: id }, { projectId: null });
      await m.delete(Project, { id });
      await this.workspace.log(me.name, 'Deleted a project', project.name, m);
    });
    return { ok: true };
  }
}

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}
  @Get() list(@Me() me: User) {
    return this.projects.list(me);
  }
  @Takes(Input) @Post() add(@Me() me: User, @Body(new Check(Input)) body: z.infer<typeof Input>) {
    return this.projects.add(me, body);
  }
  @Get(':id') get(@Me() me: User, @Param('id', Uuid) id: string) {
    return this.projects.get(me, id);
  }
  @Takes(Change) @Patch(':id') change(@Param('id', Uuid) id: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.projects.change(id, body);
  }
  @Delete(':id') remove(@Me() me: User, @Param('id', Uuid) id: string) {
    return this.projects.remove(me, id);
  }
}
