import { Injectable } from '@nestjs/common';
import { Between, type EntityManager, In, LessThan, MoreThan } from 'typeorm';
import { freeSlots, overlaps, slotName, VISIT_MINUTES } from '../../core/calendar.js';
import { newToken } from '../../core/secrets.js';
import { DAY, dayOf, MINUTE } from '../../core/time.js';
import { capital, firstName } from '../../core/words.js';
import type { Slot, VisitEvent } from '../../shared/events.js';
import type { VisitPage, VisitState, VisitView } from '../../views.js';
import { clash, missing, wrong } from '../common/problem.js';
import { Desk, type Work } from '../desk/desk.js';
import { Person, Visit } from '../entities/index.js';
import { visitView } from '../views.js';

const PUBLIC = (process.env.PUBLIC_URL ?? 'http://localhost:3800').replace(/\/$/, '');
/** The page where the person says yes or no. The secret in it is the only key. */
export const visitLink = (token: string) => `${PUBLIC}/v/${token}`;
const OPEN: VisitState[] = ['BOOKED', 'CONFIRMED'];

@Injectable()
export class CalendarService {
  constructor(private readonly desk: Desk) {}

  private busy(m: EntityManager, from: Date) {
    return m.find(Visit, { where: { state: In(OPEN), end: MoreThan(from), start: LessThan(new Date(from.getTime() + 25 * DAY)) }, order: { start: 'ASC' } });
  }
  async free({ m, shop, now }: Work): Promise<Slot[]> {
    return freeSlots(now, shop.hours, shop.timezone, await this.busy(m, now));
  }

  private tell(w: Work, type: VisitEvent, v: Visit, p: Person) {
    w.event(type, p.id, { visitId: v.id, personId: p.id, name: p.name, phone: p.phone, email: p.email, title: v.title, start: v.start.toISOString(), label: slotName(v.start, w.now, w.shop.timezone), place: v.place, link: visitLink(v.token), by: v.by });
    w.changed('Visits', 'Home', 'Results');
  }

  /** Gives null when another visit took the time in the meantime. */
  async book(w: Work, person: Person, input: { start: Date; title: string; place?: string; minutes?: number; by: Visit['by'] }) {
    // One booking at a time, so two talks can never get the same hour.
    await w.m.query('SELECT pg_advisory_xact_lock(2)');
    const end = new Date(input.start.getTime() + (input.minutes ?? VISIT_MINUTES) * MINUTE);
    if (input.by === 'HELPER' && (await this.busy(w.m, w.now)).some((v) => overlaps({ start: input.start, end }, v))) return null;
    const visit = await w.m.save(w.m.create(Visit, { personId: person.id, title: capital(input.title), place: input.place || person.address, start: input.start, end, by: input.by, token: newToken(), createdAt: w.now }));
    this.tell(w, 'visit.booked', visit, person);
    if (input.by === 'HELPER') await w.notice('VISIT', `${person.name} booked a visit`, `${capital(slotName(visit.start, w.now, w.shop.timezone))}: ${visit.title}`, '/app/calendar', 'visits');
    return visit;
  }

  async list(from: Date, to: Date): Promise<VisitView[]> {
    const { timezone } = await this.desk.shop();
    const visits = await this.desk.db.getRepository(Visit).find({ where: { start: Between(from, to) }, relations: { person: true }, order: { start: 'ASC' } });
    return visits.map((v) => visitView(v, timezone));
  }
  add(input: { personId: string; title: string; place: string; start: Date; minutes: number }) {
    return this.desk.work(async (w) => {
      const person = await w.m.findOneBy(Person, { id: input.personId });
      if (!person) throw wrong('Pick a person.', 'personId');
      if (input.start < w.now) throw wrong('Pick a time that is still to come.', 'start');
      const visit = await this.book(w, person, { ...input, by: 'OWNER' });
      return { id: visit?.id };
    });
  }
  change(id: string, input: { title?: string; place?: string; start?: Date; minutes?: number; state?: VisitState }) {
    return this.desk.work(async (w) => {
      const visit = await w.m.findOne(Visit, { where: { id }, relations: { person: true } });
      if (!visit) throw missing('visit');
      const moved = !!input.start && input.start.getTime() !== visit.start.getTime();
      if (moved && !OPEN.includes(visit.state)) throw clash('This visit is over, so it cannot move any more.');
      if (moved && input.start && input.start < w.now) throw wrong('Pick a time that is still to come.', 'start');
      const start = input.start ?? visit.start;
      const minutes = input.minutes ?? Math.round((visit.end.getTime() - visit.start.getTime()) / MINUTE);
      const cancelled = input.state === 'CANCELLED' && visit.state !== 'CANCELLED';
      Object.assign(visit, { ...(input.title && { title: capital(input.title) }), ...(input.place !== undefined && { place: input.place }), start, end: new Date(start.getTime() + minutes * MINUTE), ...(input.state && { state: input.state }), ...(moved && { remindedAt: null, state: 'BOOKED' }) });
      await w.m.save(visit);
      if (cancelled) this.tell(w, 'visit.cancelled', visit, visit.person);
      else if (moved) this.tell(w, 'visit.moved', visit, visit.person);
      w.changed('Visits', 'Home');
      return { ok: true };
    });
  }

  /** The page behind the link in a reminder. Whoever has the link may see this one visit and nothing else. */
  private async byToken(m: EntityManager, token: string) {
    const visit = await m.findOne(Visit, { where: { token }, relations: { person: true } });
    if (!visit) throw missing('visit');
    return visit;
  }
  async page(token: string): Promise<VisitPage> {
    const shop = await this.desk.shop();
    const v = await this.byToken(this.desk.db.manager, token);
    return { shop: shop.name, phone: shop.phone, name: firstName(v.person.name), title: v.title, place: v.place, start: v.start.toISOString(), label: capital(slotName(v.start, new Date(), shop.timezone)), state: v.state };
  }
  reply(token: string, coming: boolean) {
    return this.desk.work(async (w) => {
      const visit = await this.byToken(w.m, token);
      if (!OPEN.includes(visit.state) || visit.start < w.now) throw clash('This visit is over or was cancelled.');
      if (coming && visit.state === 'CONFIRMED') return { ok: true };
      visit.state = coming ? 'CONFIRMED' : 'CANCELLED';
      await w.m.save(visit);
      this.tell(w, coming ? 'visit.confirmed' : 'visit.cancelled', visit, visit.person);
      const day = slotName(visit.start, w.now, w.shop.timezone);
      if (coming) return { ok: true };
      await w.m.update(Person, { id: visit.personId }, { waitingSince: w.now, step: `Find a new time for ${firstName(visit.person.name)}` });
      await w.notice('VISIT', `${visit.person.name} cannot make it`, `The visit ${day} is cancelled. They would like another time.`, `/app/people/${visit.personId}`, 'visits');
      w.changed('People');
      return { ok: true };
    });
  }
  /** Visits of yesterday and before are done, unless somebody cancelled them. */
  async close() {
    const shop = await this.desk.find();
    if (!shop) return;
    await this.desk.db.getRepository(Visit).update({ state: In(OPEN), end: LessThan(new Date(Date.now() - 2 * 60 * MINUTE)) }, { state: 'DONE' });
  }
  today = (tz: string) => dayOf(new Date(), tz);
}
