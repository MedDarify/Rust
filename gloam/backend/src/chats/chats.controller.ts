import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiProduces } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { Me, Public } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { filterId, id, like, search, text } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { EngineService } from '../engine/engine.service.js';
import type { User } from '../entities/index.js';
import type { Piece } from '../views.js';
import { ChatsService } from './chats.service.js';

const options = { model: z.string().max(60).optional(), think: z.boolean().default(false), library: z.boolean().default(true), voice: z.boolean().default(false) };
const Ask = z.object({ text: text('a question', 20_000), fileIds: z.array(z.uuid()).max(10, 'Add at most 10 files.').default([]), projectId: id('a project').nullable().optional(), ...options });
const Again = z.object(options);
const List = z.object({ q: search, projectId: filterId });
const Change = z.object({ title: text('a title', 80), pinned: z.boolean(), projectId: id('a project').nullable() }).partial();
const Share = z.object({ on: z.boolean() });
const Rate = z.object({ feedback: z.union([z.literal(1), z.literal(0), z.literal(-1)]) });

@Controller()
export class ChatsController {
  constructor(
    private readonly chats: ChatsService,
    private readonly engine: EngineService,
  ) {}

  /** Sends pieces as they come. When the browser hangs up, the answer stops. */
  private async stream(res: Response, work: (signal: AbortSignal, send: (piece: Piece) => void) => Promise<void>) {
    const stop = new AbortController();
    res.on('close', () => !res.writableEnded && stop.abort());
    res.status(200).setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    // no-transform keeps proxies from collecting the pieces to compress them.
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    await work(stop.signal, (piece) => {
      if (!res.destroyed) res.write(`data: ${JSON.stringify(piece)}\n\n`);
    });
    res.end();
  }

  @Get('models') models() {
    return this.engine.models();
  }
  @Get('chats') list(@Me() me: User, @Query(new Check(List)) { q, projectId }: z.infer<typeof List>) {
    return this.chats.list(me, q && like(q), projectId);
  }
  /** Starts a chat with its first question. The answer comes piece by piece. */
  @ApiProduces('text/event-stream') @Takes(Ask) @Post('chats') async start(@Me() me: User, @Body(new Check(Ask)) body: z.infer<typeof Ask>, @Res() res: Response) {
    const ready = await this.chats.prepare(me, null, body);
    await this.stream(res, (signal, send) => this.chats.run(me, ready, body, signal, send));
  }
  @ApiProduces('text/event-stream') @Takes(Ask) @Post('chats/:id/messages') async ask(@Me() me: User, @Param('id', Uuid) chatId: string, @Body(new Check(Ask)) body: z.infer<typeof Ask>, @Res() res: Response) {
    const ready = await this.chats.prepare(me, chatId, body);
    await this.stream(res, (signal, send) => this.chats.run(me, ready, body, signal, send));
  }
  @ApiProduces('text/event-stream') @Takes(Again) @Post('chats/:id/again') async again(@Me() me: User, @Param('id', Uuid) chatId: string, @Body(new Check(Again)) body: z.infer<typeof Again>, @Res() res: Response) {
    const ready = await this.chats.prepareAgain(me, chatId, body.model);
    await this.stream(res, (signal, send) => this.chats.run(me, ready, body, signal, send));
  }
  @Get('chats/:id') get(@Me() me: User, @Param('id', Uuid) chatId: string) {
    return this.chats.get(me, chatId);
  }
  @Takes(Change) @Patch('chats/:id') change(@Me() me: User, @Param('id', Uuid) chatId: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.chats.change(me, chatId, body);
  }
  @Delete('chats/:id') remove(@Me() me: User, @Param('id', Uuid) chatId: string) {
    return this.chats.remove(me, chatId);
  }
  @Takes(Share) @HttpCode(200) @Post('chats/:id/share') share(@Me() me: User, @Param('id', Uuid) chatId: string, @Body(new Check(Share)) body: z.infer<typeof Share>) {
    return this.chats.share(me, chatId, body.on);
  }
  @Get('chats/:id/export') async download(@Me() me: User, @Param('id', Uuid) chatId: string, @Res() res: Response) {
    const { name, text: markdown } = await this.chats.markdown(me, chatId);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8').setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`).send(markdown);
  }
  @Takes(Rate) @HttpCode(200) @Post('messages/:id/feedback') rate(@Me() me: User, @Param('id', Uuid) messageId: string, @Body(new Check(Rate)) body: z.infer<typeof Rate>) {
    return this.chats.rate(me, messageId, body.feedback);
  }
  /** What a person sees who has the link. No account needed. */
  @Public() @Get('shared/:token') shared(@Param('token') token: string) {
    return this.chats.shared(token);
  }
}
