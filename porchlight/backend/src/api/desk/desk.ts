import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, type QueryDeepPartialEntity } from 'typeorm';
import { dayOf, minuteOf } from '../../core/time.js';
import { type DeskEvent, type Order, TOPICS } from '../../shared/events.js';
import { type Parcel, traceNow } from '../../shared/kafka.js';
import type { LivePiece, LiveTag, NoticeView } from '../../views.js';
import { Problem } from '../common/problem.js';
import { Notice, Outbox, Seen, Shop, User } from '../entities/index.js';
import { Live } from './live.js';
import { Relay } from './relay.js';

type EventData<T extends DeskEvent['type']> = Extract<DeskEvent, { type: T }>['data'];

/** One change to the shop: what it writes, whom it tells, and what the open browsers have to load again. */
export class Work {
  readonly parcels: Parcel[] = [];
  readonly pieces: LivePiece[] = [];
  constructor(
    readonly m: EntityManager,
    readonly shop: Shop,
    readonly now = new Date(),
  ) {}

  send(...parcels: Parcel[]) {
    this.parcels.push(...parcels);
  }
  when(at = this.now) {
    return { day: dayOf(at, this.shop.timezone), hour: Math.floor(minuteOf(at, this.shop.timezone) / 60) };
  }
  /** Something happened in the shop. */
  event<T extends DeskEvent['type']>(type: T, key: string, data: Omit<EventData<T>, 'day' | 'hour'>, at = this.now) {
    this.send({ topic: TOPICS.desk, key, type, at, data: { ...data, ...this.when(at) } });
  }
  /** Something has to be sent to a person. The same id is never sent twice. */
  order(id: string | undefined, data: Order['data']) {
    this.send({ topic: TOPICS.orders, key: data.personId ?? data.to, id, type: 'send', at: this.now, data });
  }
  changed(...tags: LiveTag[]) {
    this.pieces.push({ tags });
  }
  talk(talkId: string, ...tags: LiveTag[]) {
    this.pieces.push({ tags: ['Talks', ...tags], talkId });
  }
  /** For the bell, and as a text or an email if the shop wants that. */
  async notice(kind: NoticeView['kind'], title: string, detail: string, href: string, alert?: keyof Shop['alerts']) {
    const { identifiers } = await this.m.insert(Notice, { kind, title, detail, href, at: this.now });
    const ways = alert ? this.shop.alerts[alert] : ['SCREEN'];
    this.pieces.push({ tags: ['Notices', 'Home'], ...(ways.includes('SCREEN') && { toast: { title, detail, href } }) });
    if (!alert || this.shop.pausedAt) return;
    const first = await this.m.findOne(User, { where: { active: true }, order: { ring: 'ASC' } });
    const text = `${title}${detail ? `. ${detail}` : ''}`;
    for (const via of ['TEXT', 'EMAIL'] as const) {
      const to = via === 'TEXT' ? first?.phone : first?.email;
      if (first && to && ways.includes(via)) this.order(undefined, { ref: `notice:${String(identifiers[0].id)}`, kind: 'ALERT', personId: null, name: first.name, via, to, text, ...(via === 'EMAIL' && { subject: title }) });
    }
  }
}

@Injectable()
export class Desk {
  private cached: Shop | null = null;
  constructor(
    readonly db: DataSource,
    private readonly live: Live,
    private readonly relay: Relay,
  ) {}

  async find() {
    this.cached ??= await this.db.getRepository(Shop).findOneBy({ id: 1 });
    return this.cached;
  }
  async shop() {
    const shop = await this.find();
    if (!shop) throw new Problem(409, 'The shop is not set up yet. Open the start page first.');
    return shop;
  }
  /** Call after the shop was made or changed. */
  forget() {
    this.cached = null;
  }

  /**
   * Runs one change in one transaction. Its messages for Kafka are written in the same transaction (the outbox),
   * so the change and its messages both happen or both do not.
   */
  async work<T>(run: (w: Work) => Promise<T>): Promise<T> {
    const shop = await this.shop();
    const trace = traceNow();
    const { result, work } = await this.db.transaction(async (m) => {
      const w = new Work(m, shop);
      const done = await run(w);
      const rows = w.parcels.map(({ id, topic, key, type, data, at }) => ({ ...(id && { messageId: id }), topic, key, type, data, trace, ...(at && { at: new Date(at) }) })) as QueryDeepPartialEntity<Outbox>[];
      for (let i = 0; i < rows.length; i += 500) await m.insert(Outbox, rows.slice(i, i + 500));
      return { result: done, work: w };
    });
    if (work.parcels.length) this.relay.kick();
    for (const piece of work.pieces) this.live.push(piece);
    return result;
  }
  /** The same for a message from Kafka. Kafka can bring a message twice; the second time nothing happens. */
  async once(id: string, run: (w: Work) => Promise<void>) {
    await this.work(async (w) => {
      const { raw } = (await w.m.createQueryBuilder().insert().into(Seen).values({ id }).orIgnore().returning('id').execute()) as { raw: unknown[] };
      if (raw.length) await run(w);
    });
  }
}
