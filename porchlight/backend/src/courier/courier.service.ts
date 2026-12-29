import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { DataSource, In, LessThan, LessThanOrEqual } from 'typeorm';
import { slotName } from '../core/calendar.js';
import { DAY, HOUR } from '../core/time.js';
import { firstName } from '../core/words.js';
import { type DeskEvent, type Order, type Report, TOPICS, type VisitTold } from '../shared/events.js';
import { Bus } from '../shared/kafka.js';
import { Knowledge } from '../shared/knowledge.js';
import { Job } from './job.js';
import { verdict } from './rules.js';

const TICK = Number(process.env.COURIER_TICK_MS ?? 1000);

/**
 * Sends texts and emails, at the right time and never to somebody who wants to be left alone.
 * Porchlight has no contract with a phone company: "sent" means that the message is written down in the shop.
 * To send for real, deliver() is the one place to change.
 */
@Injectable()
export class CourierService implements OnApplicationShutdown {
  private readonly log = new Logger('Courier');
  private timer?: NodeJS.Timeout;
  private busy: Promise<void> | null = null;
  constructor(
    private readonly db: DataSource,
    private readonly bus: Bus,
    private readonly knowledge: Knowledge,
  ) {}

  /** Called when the knowledge is there. Before that the courier would not know the quiet hours. */
  start() {
    this.timer = setInterval(() => {
      this.busy ??= this.tick().catch((e) => this.log.warn(String(e))).finally(() => (this.busy = null));
    }, TICK);
  }
  async onApplicationShutdown() {
    clearInterval(this.timer);
    await this.busy;
  }

  async order({ id, data }: Order) {
    await this.db.getRepository(Job).createQueryBuilder().insert().values({ id, ...data, subject: data.subject ?? '', due: new Date() }).orIgnore().execute();
  }

  /** Every booked visit gets a reminder, one day before if nobody chose something else. */
  async visit(event: DeskEvent) {
    if (!event.type.startsWith('visit.')) return;
    const v = event.data as VisitTold;
    const jobs = this.db.getRepository(Job);
    const start = new Date(v.start);
    const id = `visit:${v.visitId}:${v.start}`;
    // The old reminder is wrong as soon as the visit moves or is cancelled. An order that comes late changes nothing.
    if (event.type === 'visit.moved') await jobs.createQueryBuilder().update().set({ state: 'STOPPED', why: 'The visit moved.', doneAt: new Date() }).where(`ref = :ref AND state = 'WAITING' AND id <> :id`, { ref: `visit:${v.visitId}`, id }).execute();
    if (event.type === 'visit.cancelled') await jobs.update({ ref: `visit:${v.visitId}`, state: 'WAITING' }, { state: 'STOPPED', why: 'The visit was cancelled.', doneAt: new Date() });
    if (event.type !== 'visit.booked' && event.type !== 'visit.moved') return;
    const to = v.phone ?? v.email;
    if (!to || start.getTime() < Date.now()) return;
    const { shop, helpers } = this.knowledge;
    const before = (helpers.get('reminders')?.hoursBefore ?? 24) * HOUR;
    const due = new Date(Math.max(Date.now(), start.getTime() - before));
    const when = shop ? slotName(start, due, shop.timezone) : v.label;
    const text = `Hi ${firstName(v.name)}, this is the AI helper of ${shop?.name ?? 'the shop'}. We visit you ${when}${v.place ? ` at ${v.place}` : ''}: ${v.title}. Is that still good for you? ${v.link}`;
    await jobs.createQueryBuilder().insert().values({ id, ref: `visit:${v.visitId}`, kind: 'REMINDER', personId: v.personId, name: v.name, via: v.phone ? 'TEXT' : 'EMAIL', to, subject: `Your visit ${when}`, text, due }).orIgnore().execute();
  }

  /** Takes what is due. SKIP LOCKED lets several couriers work side by side without sending something twice. */
  private async tick() {
    const { shop, rules, helpers } = this.knowledge;
    if (!shop) return;
    await this.db.transaction(async (m) => {
      const now = new Date();
      const due = await m.find(Job, { where: { state: 'WAITING', due: LessThanOrEqual(now) }, order: { due: 'ASC' }, take: 50, lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' } });
      for (const job of due) {
        const tries = job.kind === 'OUTREACH' ? await m.countBy(Job, { to: job.to, kind: 'OUTREACH', state: 'SENT' }) : 0;
        const off = job.kind === 'REMINDER' && helpers.get('reminders')?.on === false;
        const v = off ? { do: 'STOP' as const, why: 'The reminders are switched off.' } : verdict(job, now, shop, rules, tries);
        if (v.do === 'WAIT') {
          await m.update(Job, { id: job.id }, { due: v.until });
          continue;
        }
        const state = v.do === 'SEND' ? 'SENT' : 'STOPPED';
        const why = v.do === 'STOP' ? v.why : '';
        if (state === 'SENT') await this.deliver(job);
        await m.update(Job, { id: job.id }, { state, why, doneAt: now });
        const { ref, kind, personId, name, via, to, subject, text } = job;
        const data: Report['data'] = { ref, kind, personId, name, via, to, text, ...(subject && { subject }), ...(why && { why }) };
        // The report has a fixed id. If the courier stops right here and sends it again, the api notices.
        await this.bus.send({ topic: TOPICS.reports, key: personId ?? to, id: `report:${job.id}`, type: state === 'SENT' ? 'sent' : 'stopped', data });
      }
      if (due.length) await m.delete(Job, { state: In(['SENT', 'STOPPED']), doneAt: LessThan(new Date(now.getTime() - 90 * DAY)) });
    });
  }
  private async deliver(job: Job) {
    this.log.log(`${job.via === 'TEXT' ? 'Text' : 'Email'} (${job.kind.toLowerCase()}) is on its way`);
  }
}
