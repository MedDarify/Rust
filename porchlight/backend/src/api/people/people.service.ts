import { Injectable } from '@nestjs/common';
import { Brackets, type EntityManager } from 'typeorm';
import { faceOf } from '../../core/face.js';
import { MINUTE } from '../../core/time.js';
import type { Channel, Fact } from '../../shared/events.js';
import type { People, PersonView } from '../../views.js';
import { like } from '../common/fields.js';
import { clash, missing } from '../common/problem.js';
import { Desk, type Work } from '../desk/desk.js';
import { Person, Talk, Visit } from '../entities/index.js';
import { KnowledgeService } from '../team/knowledge.service.js';
import { iso, personLine, talkLine, visitView } from '../views.js';

export type Show = 'ALL' | 'WAITING' | 'NEW' | 'CUSTOMER' | 'ALONE';
type Contact = { name?: string | null; phone?: string | null; email?: string | null };
const digits = (phone: string) => phone.replace(/\D/g, '').slice(-9);
const PAGE = 40;

@Injectable()
export class PeopleService {
  constructor(
    private readonly desk: Desk,
    private readonly knowledge: KnowledgeService,
  ) {}

  /** Somebody we already know by the number or the address. */
  async known(m: EntityManager, { phone, email }: Contact) {
    if (!phone && !email) return null;
    return m
      .createQueryBuilder(Person, 'p')
      .where(new Brackets((q) => {
        if (email) q.orWhere('lower(p.email) = :email', { email: email.toLowerCase() });
        if (phone) q.orWhere(`right(regexp_replace(p.phone, '\\D', '', 'g'), 9) = :phone`, { phone: digits(phone) });
      }))
      .orderBy('p.firstSeen')
      .getOne();
  }
  async meet(w: Work, contact: Contact, channel: Channel, at = w.now) {
    const name = contact.name || (channel === 'PHONE' ? 'Unknown caller' : 'Website visitor');
    const person = await w.m.save(w.m.create(Person, { name, phone: contact.phone ?? null, email: contact.email ?? null, face: faceOf(contact.name || contact.phone || contact.email || String(at.getTime())), channel, firstSeen: at, lastSeen: at }));
    w.event('person.new', person.id, { personId: person.id, channel }, at);
    return person;
  }
  async leaveAlone(w: Work, person: Person, alone: boolean) {
    person.leaveAlone = alone;
    if (alone) Object.assign(person, { waitingSince: null, step: '', stepBy: null });
    await w.m.save(person);
    // The courier reads the list from the same topic as the helpers, so it stops too.
    await this.knowledge.shop(w);
    w.changed('People', 'Home', 'Team');
  }

  async list(q: string, show: Show, page: number): Promise<People> {
    const people = this.desk.db.getRepository(Person);
    const find = people.createQueryBuilder('p').orderBy('p.waitingSince', 'ASC', 'NULLS LAST').addOrderBy('p.lastSeen', 'DESC').skip(page * PAGE).take(PAGE);
    if (show === 'WAITING') find.andWhere('p.waitingSince IS NOT NULL');
    if (show === 'NEW' || show === 'CUSTOMER') find.andWhere('p.kind = :show', { show });
    if (show === 'ALONE') find.andWhere('p.leaveAlone');
    if (q) find.andWhere(new Brackets((b) => b.where('p.name ILIKE :q').orWhere('p.want ILIKE :q').orWhere('p.phone ILIKE :q').orWhere('p.email ILIKE :q')), { q: like(q) });
    const [[found, total], counts] = await Promise.all([
      find.getManyAndCount(),
      people.createQueryBuilder('p').select('count(p.waiting_since)::int', 'waiting').addSelect(`count(*) FILTER (WHERE p.kind = 'CUSTOMER')::int`, 'customers').getRawOne<{ waiting: number; customers: number }>(),
    ]);
    return { total, waiting: counts?.waiting ?? 0, customers: counts?.customers ?? 0, people: found.map(personLine) };
  }
  async one(id: string): Promise<PersonView> {
    const { timezone } = await this.desk.shop();
    const m = this.desk.db.manager;
    const [person, talks, visits] = await Promise.all([
      m.findOneBy(Person, { id }),
      m.find(Talk, { where: { personId: id, test: false }, relations: { person: true }, order: { startedAt: 'DESC' }, take: 30 }),
      m.find(Visit, { where: { personId: id }, relations: { person: true }, order: { start: 'DESC' }, take: 20 }),
    ]);
    if (!person) throw missing('person');
    return { ...personLine(person), address: person.address, facts: person.facts, asks: person.asks, firstSeen: iso(person.firstSeen), talks: talks.map(talkLine), visits: visits.map((v) => visitView(v, timezone)) };
  }

  add(input: { name: string; phone: string; email: string; address: string; want: string }) {
    return this.desk.work(async (w) => {
      const there = await this.known(w.m, input);
      if (there) throw clash(`${there.name} already has this ${input.email && there.email === input.email ? 'email address' : 'phone number'}.`, input.email && there.email === input.email ? 'email' : 'phone');
      const person = await w.m.save(w.m.create(Person, { ...input, phone: input.phone || null, email: input.email || null, face: faceOf(input.name), firstSeen: w.now, lastSeen: w.now }));
      w.changed('People');
      return { id: person.id };
    });
  }
  change(id: string, { leaveAlone, waiting, ...input }: Partial<Pick<Person, 'name' | 'phone' | 'email' | 'address' | 'want' | 'kind' | 'step' | 'leaveAlone'> & { facts: Fact[]; waiting: boolean }>) {
    return this.desk.work(async (w) => {
      const person = await w.m.findOneBy(Person, { id });
      if (!person) throw missing('person');
      Object.assign(person, input, { phone: input.phone === undefined ? person.phone : input.phone || null, email: input.email === undefined ? person.email : input.email || null });
      if (waiting === true) person.waitingSince ??= w.now;
      if (waiting === false) {
        // Somebody of the shop took care of this person.
        if (person.waitingSince) w.event('person.called', person.id, { personId: person.id, waitedMinutes: Math.round((w.now.getTime() - person.waitingSince.getTime()) / MINUTE) });
        Object.assign(person, { waitingSince: null, step: '', stepBy: null, asks: [] });
      }
      if (leaveAlone !== undefined && leaveAlone !== person.leaveAlone) await this.leaveAlone(w, person, leaveAlone);
      await w.m.save(person);
      w.changed('People', 'Home');
      return { ok: true };
    });
  }
  remove(id: string) {
    return this.desk.work(async (w) => {
      const person = await w.m.findOneBy(Person, { id });
      if (!person) throw missing('person');
      await w.m.remove(person);
      if (person.leaveAlone) await this.knowledge.shop(w);
      w.changed('People', 'Home', 'Talks', 'Visits');
      return { ok: true };
    });
  }
}
