import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { Me } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { filterId, id, like, pick, search, text } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import type { User } from '../entities/index.js';
import { DocsService } from './docs.service.js';

const Block = z.object({ id: z.string().min(1).max(40), type: pick(['title', 'heading', 'text', 'bullet', 'todo', 'note']), text: z.string().max(20_000, 'This paragraph is too long.'), done: z.boolean().optional() });
const blocks = z.array(Block).max(1000, 'This document is too long.').refine((b) => new Set(b.map((x) => x.id)).size === b.length, 'Two parts have the same id.');
const title = text('a title', 120);
const project = id('a project').nullable().optional();
const Add = z.object({ title, blocks: blocks.default([]), projectId: project, chatId: z.uuid().nullable().optional() });
const Change = z.object({ version: z.int(), title: title.optional(), blocks: blocks.optional(), projectId: project });
const Wish = z.object({ wish: text('what to change', 500), ids: z.array(z.string().max(40)).max(200).default([]), model: z.string().max(60).optional() });
const Version = z.object({ version: z.int().min(1) });
const List = z.object({ q: search, projectId: filterId });

@Controller('documents')
export class DocsController {
  constructor(private readonly docs: DocsService) {}

  @Get() list(@Query(new Check(List)) { q, projectId }: z.infer<typeof List>) {
    return this.docs.list(q && like(q), projectId);
  }
  @Takes(Add) @Post() add(@Me() me: User, @Body(new Check(Add)) body: z.infer<typeof Add>) {
    return this.docs.add(me.id, me.name, body);
  }
  @Get(':id') get(@Param('id', Uuid) docId: string) {
    return this.docs.get(docId);
  }
  /** Send the version you started from. If someone was faster, the answer is 409. */
  @Takes(Change) @Patch(':id') change(@Me() me: User, @Param('id', Uuid) docId: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.docs.change(me, docId, body);
  }
  @Delete(':id') remove(@Me() me: User, @Param('id', Uuid) docId: string) {
    return this.docs.remove(me, docId);
  }
  @Takes(Wish) @HttpCode(200) @Post(':id/suggest') suggest(@Me() me: User, @Param('id', Uuid) docId: string, @Body(new Check(Wish)) body: z.infer<typeof Wish>) {
    return this.docs.suggest(me, docId, body.wish, body.ids, body.model);
  }
  @Get(':id/versions') versions(@Param('id', Uuid) docId: string) {
    return this.docs.versions(docId);
  }
  @Takes(Version) @HttpCode(200) @Post(':id/restore') restore(@Me() me: User, @Param('id', Uuid) docId: string, @Body(new Check(Version)) body: z.infer<typeof Version>) {
    return this.docs.restore(me, docId, body.version);
  }
  @Get(':id/export') async download(@Param('id', Uuid) docId: string, @Res() res: Response) {
    const { name, text: markdown } = await this.docs.markdown(docId);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8').setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`).send(markdown);
  }
}
