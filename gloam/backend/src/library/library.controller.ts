import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';
import type { Response } from 'express';
import type {} from 'multer';
import { z } from 'zod';
import { Me } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { filterId, id, like, page, pick, search, text } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { FORMS, RATIOS } from '../core/pictures.js';
import { FILE_KINDS, type User } from '../entities/index.js';
import { LibraryService } from './library.service.js';

const List = z.object({ q: search, kind: z.enum(FILE_KINDS).optional().catch(undefined), projectId: filterId, starred: z.stringbool().catch(false), sort: z.enum(['new', 'name', 'size']).catch('new'), page });
const Upload = z.object({ projectId: filterId });
const Change = z.object({ name: text('a name', 150), starred: z.boolean(), projectId: id('a project').nullable() }).partial();
const Remove = z.object({ ids: z.array(z.uuid()).min(1, 'Pick at least one file.').max(100) });
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const part = z.number().min(0).max(1);
export const RecipeInput = z.object({ seed: z.int().min(0), form: z.enum(FORMS), colors: z.array(color).min(1).max(5), light: part, soft: part, grain: part, count: z.int().min(1).max(12), ratio: z.enum(RATIOS), prompt: z.string().max(300) });
const Draw = z.object({ prompt: text('what to draw', 300), seed: z.int().min(0).max(1e9), form: pick(FORMS).optional(), ratio: pick(RATIOS).optional() });
const Edit = z.object({ recipe: RecipeInput, wish: text('what to change', 200) });
const Keep = z.object({ recipe: RecipeInput, projectId: id('a project').nullable().default(null) });

@Controller()
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @Get('files') list(@Query(new Check(List)) query: z.infer<typeof List>) {
    return this.library.list({ ...query, q: query.q && like(query.q) });
  }
  /** Up to 10 files of 10 MB, in the field "files". */
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 10, { limits: { fileSize: 10 * 1024 * 1024 } }))
  @Post('files')
  upload(@Me() me: User, @UploadedFiles() files: Express.Multer.File[] | undefined, @Body(new Check(Upload)) body: z.infer<typeof Upload>) {
    // Browsers send names as UTF-8, and the parser reads them as Latin-1.
    return this.library.upload(me, (files ?? []).map((f) => ({ name: Buffer.from(f.originalname, 'latin1').toString('utf8'), data: f.buffer })), body.projectId ?? null);
  }
  @Takes(Remove) @HttpCode(200) @Post('files/delete') remove(@Me() me: User, @Body(new Check(Remove)) body: z.infer<typeof Remove>) {
    return this.library.remove(me, body.ids);
  }
  @Get('files/:id') detail(@Me() me: User, @Param('id', Uuid) fileId: string) {
    return this.library.detail(me, fileId);
  }
  @Takes(Change) @Patch('files/:id') change(@Me() me: User, @Param('id', Uuid) fileId: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.library.change(me, fileId, body);
  }
  @Get('files/:id/table') table(@Param('id', Uuid) fileId: string, @Query(new Check(z.object({ page }))) query: { page: number }) {
    return this.library.table(fileId, query.page);
  }
  @Get('files/:id/raw') async raw(@Param('id', Uuid) fileId: string, @Res() res: Response) {
    const file = await this.library.bytes(fileId);
    // Nothing a person uploads may run in this site.
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Type', file.image ? file.mime : 'application/octet-stream');
    res.setHeader('Content-Disposition', `${file.image ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    if (file.image) res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(file.data);
  }

  @Takes(Draw) @HttpCode(200) @Post('pictures') draw(@Me() me: User, @Body(new Check(Draw)) { prompt, seed, ...wish }: z.infer<typeof Draw>) {
    return this.library.draw(me, prompt, seed, wish);
  }
  @Takes(Edit) @HttpCode(200) @Post('pictures/change') edit(@Me() me: User, @Body(new Check(Edit)) body: z.infer<typeof Edit>) {
    return this.library.edit(me, body.recipe, body.wish);
  }
  @Takes(Keep) @Post('pictures/keep') keep(@Me() me: User, @Body(new Check(Keep)) body: z.infer<typeof Keep>) {
    return this.library.keep(me, body.recipe, body.projectId);
  }
}
