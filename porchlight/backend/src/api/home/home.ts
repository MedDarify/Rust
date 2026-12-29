import { Controller, Get, HttpCode, Injectable, type MessageEvent, Post, Query, Sse } from '@nestjs/common';
import { Between, In, IsNull, MoreThan, Not } from 'typeorm';
import type { Observable } from 'rxjs';
import { z } from 'zod';
import { addDays, at, DAY, dayOf } from '../../core/time.js';
import type { AskResults } from '../../shared/events.js';
import type { Home, NoticeView, Results, Scenes } from '../../views.js';
import { Me, Public } from '../common/access.js';
import { day } from '../common/fields.js';
import { Check, wrong } from '../common/problem.js';
import { Desk } from '../desk/desk.js';
import { Live } from '../desk/live.js';
import { Activity, Answer, Notice, Person, Talk, User, Visit } from '../entities/index.js';
import { answerView, iso, personLine, visitView } from '../views.js';
import { Asking } from './asking.js';
import { Watcher } from './watcher.js';

const Range = z.object({ from: day, to: day });
const Tail = z.object({ topic: z.string().max(60).optional().catch(undefined) });

@Injectable()
export class HomeService {
  constructor(
    private readonly desk: Desk,
    private readonly asking: Asking,
    private readonly watcher: Watcher,
  ) {}

  /** Today at a glance, straight from the database of the shop. */
  async home(): Promise<Home> {
    const { timezone: tz } = await this.desk.shop();
    const m = this.desk.db.manager;
    const now = new Date();
    const today = dayOf(now, tz);
    const [start, end] = [at(today, 0, tz), at(addDays(today, 1), 0, tz)];
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const [talks, visits, booked, needs, waiting, since, answers] = await Promise.all([
      m.find(Talk, { where: { startedAt: MoreThan(at(days[0], 0, tz)), test: false, ours: false }, select: { id: true, channel: true, startedAt: true, outcome: true } }),
      m.find(Visit, { where: { start: Between(start, new Date(end.getTime() - 1)), state: Not('CANCELLED') }, relations: { person: true }, order: { start: 'ASC' } }),
      m.find(Visit, { where: { start: MoreThan(now), state: In(['BOOKED', 'CONFIRMED']) }, select: { id: true, start: true } }),
      m.find(Person, { where: { waitingSince: Not(IsNull()) }, order: { waitingSince: 'ASC' }, take: 6 }),
      m.countBy(Person, { waitingSince: Not(IsNull()) }),
      m.findOne(Person, { where: { waitingSince: Not(IsNull()) }, order: { waitingSince: 'ASC' } }),
      m.find(Answer, { where: { state: 'WAITING' }, order: { updatedAt: 'DESC' }, take: 5 }),
    ]);
    const per = Map.groupBy(talks, (t) => dayOf(t.startedAt, tz));
    const n = (d: string, channel?: Talk['channel']) => (per.get(d) ?? []).filter((t) => !channel || t.channel === channel).length;
    const calls = (per.get(today) ?? []).filter((t) => t.channel === 'PHONE');
    const tomorrow = addDays(today, 1);
    return {
      today,
      talked: { n: n(today), before: (per.get(addDays(today, -1)) ?? []).filter((t) => now.getTime() - t.startedAt.getTime() >= DAY).length },
      calls: { n: calls.length, handed: calls.filter((t) => t.outcome === 'HANDED').length },
      booked: { n: booked.length, tomorrow: booked.filter((v) => dayOf(v.start, tz) === tomorrow).length },
      waiting: { n: waiting, since: since?.waitingSince ? iso(since.waitingSince) : null },
      needs: needs.map(personLine),
      visits: visits.map((v) => visitView(v, tz)),
      week: days.map((d) => ({ day: d, PHONE: n(d, 'PHONE'), CHAT: n(d, 'CHAT'), EMAIL: n(d, 'EMAIL') })),
      answers: answers.map(answerView),
    };
  }
  /** The results are counted by another service. The question and its answer both travel over Kafka. */
  results(range: AskResults): Promise<Results> {
    if (range.to < range.from || addDays(range.from, 366) < range.to) throw wrong('Pick a period of at most one year.');
    return this.asking.results(range);
  }

  async notices(user: User): Promise<NoticeView[]> {
    const list = await this.desk.db.getRepository(Notice).find({ order: { at: 'DESC' }, take: 40 });
    return list.map((n) => ({ id: n.id, kind: n.kind, title: n.title, detail: n.detail, href: n.href, at: iso(n.at), fresh: n.at > user.bellSeenAt }));
  }
  async seen(user: User) {
    await this.desk.db.getRepository(User).update({ id: user.id }, { bellSeenAt: new Date() });
    return { ok: true };
  }

  async scenes(topic?: string): Promise<Scenes> {
    const repo = this.desk.db.getRepository(Activity);
    const [activity, lag, dead] = await Promise.all([repo.find({ ...(topic && { where: { topic } }), order: { id: 'DESC' }, take: 60 }), this.watcher.lag(), this.watcher.dead()]);
    return { lag, dead, activity: activity.map((a) => ({ id: a.id, topic: a.topic, partition: a.partition, offset: a.offset, key: a.key, type: a.type, from: a.from, ms: Math.max(0, a.at.getTime() - a.sentAt.getTime()), at: iso(a.sentAt), data: a.data })) };
  }
}

@Controller()
export class HomeController {
  constructor(
    private readonly service: HomeService,
    private readonly live: Live,
    private readonly desk: Desk,
  ) {}

  @Get('home') home() {
    return this.service.home();
  }
  @Get('results') results(@Query(new Check(Range)) range: z.infer<typeof Range>) {
    return this.service.results(range);
  }
  @Get('notices') notices(@Me() me: User) {
    return this.service.notices(me);
  }
  @HttpCode(200) @Post('notices/seen') seen(@Me() me: User) {
    return this.service.seen(me);
  }
  /** The last messages of all topics, and how far each service has read. */
  @Get('scenes') scenes(@Query(new Check(Tail)) { topic }: z.infer<typeof Tail>) {
    return this.service.scenes(topic);
  }
  /** News for the open pages: which lists changed, and what to show in a corner. */
  @Sse('live') news(): Observable<MessageEvent> {
    return this.live.shop() as Observable<MessageEvent>;
  }
  @Public() @Get('health') async health() {
    await this.desk.db.query('SELECT 1');
    return { ok: true };
  }
}
