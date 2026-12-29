import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req, type MessageEvent, Sse } from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import { z } from 'zod';
import { HOUR } from '../../core/time.js';
import { CHANNELS } from '../../shared/events.js';
import { Public } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { email, page, pick, search, text } from '../common/fields.js';
import { Check, Problem, Uuid } from '../common/problem.js';
import { Desk } from '../desk/desk.js';
import { Live } from '../desk/live.js';
import { OUTCOMES } from '../entities/talks.js';
import { TalksService } from './talks.service.js';

const Find = z.object({ q: search, channel: z.enum(['ALL', ...CHANNELS]).catch('ALL'), outcome: z.enum(['ALL', ...OUTCOMES]).catch('ALL'), page });
const Say = z.object({ text: text('a message', 2000) });
const Rate = z.object({ rating: z.union([z.literal(1), z.literal(-1), z.null()], { error: 'Choose good or not good.' }), note: z.string().trim().max(500).default('') });
const Hand = z.object({ taken: z.boolean() });

@Controller('talks')
export class TalksController {
  constructor(private readonly talks: TalksService) {}

  @Get() list(@Query(new Check(Find)) { q, channel, outcome, page }: z.infer<typeof Find>) {
    return this.talks.list(q, channel, outcome, page);
  }
  @Get(':id') one(@Param('id', Uuid) id: string) {
    return this.talks.one(id);
  }
  /** Did the helper do well? */
  @Takes(Rate) @Patch(':id/rating') rate(@Param('id', Uuid) id: string, @Body(new Check(Rate)) body: z.infer<typeof Rate>) {
    return this.talks.rate(id, body.rating, body.note);
  }
  /** Answers as a person of the shop. The helper stays quiet from then on. */
  @Takes(Say) @Post(':id/lines') say(@Param('id', Uuid) id: string, @Body(new Check(Say)) body: z.infer<typeof Say>) {
    return this.talks.answer(id, body.text);
  }
  /** Takes a conversation over from the helper, or gives it back. */
  @Takes(Hand) @Patch(':id/hand') hand(@Param('id', Uuid) id: string, @Body(new Check(Hand)) body: z.infer<typeof Hand>) {
    return this.talks.hand(id, body.taken);
  }
  @HttpCode(200) @Post(':id/end') end(@Param('id', Uuid) id: string) {
    return this.talks.end(id);
  }
}

const phone = z.string().trim().max(30, 'That number is too long.').refine((t) => t === '' || t.replace(/\D/g, '').length >= 7, 'Enter the whole phone number.');
const Start = z.object({ channel: pick(['PHONE', 'CHAT']), text: z.string().trim().max(2000).default(''), phone: phone.default('') });
const Letter = z.object({ name: text('your name', 80), email, subject: text('a subject', 120), text: text('your message', 4000) });

/** For customers. No sign-in: whoever has the token of a conversation may go on with it. */
@Public()
@Controller('visitor')
export class VisitorController {
  private readonly seen = new Map<string, number[]>();
  constructor(
    private readonly talks: TalksService,
    private readonly desk: Desk,
    private readonly live: Live,
  ) {}

  /** Everybody can reach these routes, so one address gets a limit. */
  private limit(req: Request, what: string, most: number) {
    const key = `${what}:${req.ip}`;
    const now = Date.now();
    if (this.seen.size > 20_000) this.seen.clear();
    const list = (this.seen.get(key) ?? []).filter((t) => t > now - HOUR);
    if (list.length >= most) throw new Problem(429, 'That was a lot of messages. Please call us, or try again in an hour.');
    this.seen.set(key, [...list, now]);
  }

  /** What the public page needs to know about the shop. */
  @Get('shop') async shop() {
    const s = await this.desk.shop();
    return { name: s.name, owner: s.owner.split(' ')[0], phone: s.phone, about: s.about, address: s.address, hours: s.hours, timezone: s.timezone, paused: !!s.pausedAt };
  }
  @Takes(Start) @Post('talks') async start(@Req() req: Request, @Body(new Check(Start)) body: z.infer<typeof Start>) {
    this.limit(req, 'talk', 60);
    const talk = await this.talks.start({ channel: body.channel, ...(body.phone && { phone: body.phone }) });
    if (body.text) await this.talks.hear(talk.id, body.text);
    return this.talks.visitor(talk.token ?? '');
  }
  /** A letter from the contact form. */
  @Takes(Letter) @Post('letters') async letter(@Req() req: Request, @Body(new Check(Letter)) body: z.infer<typeof Letter>) {
    this.limit(req, 'talk', 60);
    const talk = await this.talks.start({ channel: 'EMAIL', subject: body.subject, name: body.name, email: body.email });
    await this.talks.hear(talk.id, body.text);
    return this.talks.visitor(talk.token ?? '');
  }
  @Get('talks/:token') one(@Param('token') token: string) {
    return this.talks.visitor(token);
  }
  @Takes(Say) @Post('talks/:token/lines') async say(@Req() req: Request, @Param('token') token: string, @Body(new Check(Say)) body: z.infer<typeof Say>) {
    this.limit(req, 'line', 600);
    await this.talks.hear((await this.talks.byToken(token)).id, body.text);
    return this.talks.visitor(token);
  }
  @HttpCode(200) @Post('talks/:token/end') async end(@Param('token') token: string) {
    return this.talks.end((await this.talks.byToken(token)).id);
  }
  /** Says "changed" whenever there is something new in this conversation. */
  @Sse('talks/:token/live') async news(@Param('token') token: string): Promise<Observable<MessageEvent>> {
    return this.live.talk((await this.talks.byToken(token)).id) as Observable<MessageEvent>;
  }
}
