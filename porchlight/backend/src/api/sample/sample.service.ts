import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import type { EntityManager, EntityTarget, ObjectLiteral, QueryDeepPartialEntity } from 'typeorm';
import { type Busy, freeSlots, isOpen, slotName } from '../../core/calendar.js';
import { allHelpers, ALERTS, RULES } from '../../core/defaults.js';
import { faceOf } from '../../core/face.js';
import { random, type Random } from '../../core/random.js';
import { hashPassword, newToken } from '../../core/secrets.js';
import { addDays, at, DAY, dayOf, HOUR, isTimezone, MINUTE, weekday } from '../../core/time.js';
import { firstName, named } from '../../core/words.js';
import type { Team } from '../../helpers/builtin.js';
import type { Channel } from '../../shared/events.js';
import { visitLink } from '../calendar/calendar.service.js';
import { Desk, type Work } from '../desk/desk.js';
import { Answer, Helper, Lead, Line, Lookup, Notice, Person, Shop, Talk, User, Visit } from '../entities/index.js';
import { KnowledgeService } from '../team/knowledge.service.js';
import { play } from './play.js';
import { ABOUT, ANSWERS, BUSINESSES, CALLBACKS, FIRST, INFO, JOBS, LAST, letter, MEMBERS, MONTHS, NAME, OPEN, PAGES, PRICES, REASONS, REPLIES, SHOP_HOURS, STREETS, TOWNS, WISHES } from './shop.js';

const DAYS = Number(process.env.SAMPLE_DAYS ?? 62);
/** How many conversations start in each hour of a day, compared with the others. */
const HOURS = [1, 1, 0, 0, 0, 1, 3, 7, 12, 16, 17, 15, 11, 12, 14, 13, 11, 9, 8, 7, 6, 4, 3, 2];
const WEEK = [0.35, 1.15, 1, 1, 1.05, 0.95, 0.55];
type World = { team: Team; people: Person[]; busy: (Busy & { personId: string })[]; answers: Answer[]; open: Answer[] };

/** Fills an empty installation with a garden shop, so there is something to look at. Only with SAMPLE_PASSWORD. */
@Injectable()
export class SampleService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('Sample');
  private timer?: NodeJS.Timeout;
  constructor(
    private readonly desk: Desk,
    private readonly knowledge: KnowledgeService,
  ) {}

  async onApplicationBootstrap() {
    const password = process.env.SAMPLE_PASSWORD;
    if (password && !(await this.desk.find())) await this.fill(password);
    if (!(await this.desk.find())?.sample) return;
    await this.catchUp();
    this.timer = setInterval(() => void this.catchUp().catch((e) => this.log.warn(String(e))), HOUR);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  private async fill(password: string) {
    const wish = process.env.SHOP_TIMEZONE || 'America/New_York';
    const timezone = isTimezone(wish) ? wish : 'UTC';
    const began = Date.now();
    const passwordHash = await hashPassword(password);
    const start = new Date(began - (DAYS + 1) * DAY);
    await this.desk.db.transaction(async (m) => {
      await m.insert(Shop, { id: 1, name: NAME, owner: MEMBERS[0].name, timezone, phone: '(561) 555-0100', website: 'fernhillgardens.example', address: '2 Orchard Lane, Fernhill', about: ABOUT, hours: SHOP_HOURS, info: INFO, rules: RULES, alerts: ALERTS, sample: true, createdAt: start });
      for (const [ring, { key, ...u }] of MEMBERS.entries()) await m.insert(User, { ...u, ring, email: `${key}@porchlight.test`, passwordHash, face: faceOf(u.name), createdAt: start, bellSeenAt: new Date(began - 20 * HOUR) });
      await m.insert(Helper, allHelpers(NAME));
      await m.insert(Answer, ANSWERS.map((a, i) => ({ question: a.question, text: a.text, quotes: a.ask, state: 'APPROVED' as const, source: 'Written by you', createdAt: start, updatedAt: new Date(start.getTime() + i * 1.5 * DAY) })));
    });
    this.desk.forget();
    await this.desk.work((w) => this.knowledge.everything(w));
    await this.live(start);
    this.log.log(`Filled the shop with ${DAYS} days of sample data in ${Date.now() - began} ms`);
  }

  /** The sample shop has a life of its own: what is missing since the last conversation comes in now. */
  private async catchUp() {
    const last = await this.desk.db.getRepository(Talk).createQueryBuilder('t').select('max(t.startedAt)', 'at').getRawOne<{ at: Date | null }>();
    const since = Math.max(last?.at?.getTime() ?? 0, Date.now() - DAYS * DAY);
    if (Date.now() - since > 4 * HOUR) await this.live(new Date(since));
  }

  private live(from: Date) {
    return this.desk.work(async (w) => {
      const tz = w.shop.timezone;
      const answers = await w.m.find(Answer);
      const shop = { name: w.shop.name, owner: firstName(w.shop.owner), phone: w.shop.phone, about: w.shop.about, timezone: tz, hours: w.shop.hours, info: w.shop.info, paused: false };
      const approved = answers.filter((a) => a.state === 'APPROVED');
      const visits = await w.m.find(Visit);
      const world: World = {
        team: { shop, helper: { id: 'chat', on: true, greeting: '', signature: '', book: true, askContact: true, hoursBefore: 24 }, answers: approved },
        people: await w.m.find(Person, { where: { leaveAlone: false } }),
        busy: visits.filter((v) => v.state !== 'CANCELLED'), answers: approved, open: answers.filter((a) => a.state === 'WAITING'),
      };
      const out = { people: new Map<string, Person>(), talks: [] as Talk[], lines: [] as Partial<Line>[], visits: [] as Visit[], notices: [] as Partial<Notice>[] };
      const today = dayOf(w.now, tz);
      const old = new Set(world.people.map((p) => p.id));
      if (!world.people.length) for (let i = 0; i < 24; i++) this.person(w, world, out, random(`regular ${i}`), from, 'CUSTOMER');
      const first = dayOf(from, tz);
      const planned = visits.length ? visits.reduce((d, v) => (v.by === 'OWNER' && dayOf(v.start, tz) > d ? dayOf(v.start, tz) : d), first) : addDays(first, -1);
      for (let day = addDays(planned, 1); day <= addDays(today, 11); day = addDays(day, 1)) this.jobs(w, world, out, day);
      for (let day = first; day <= today; day = addDays(day, 1)) this.day(w, world, out, day, from);
      // Whatever day it is, a new sample shop has something to decide.
      if (!old.size) for (const [i, topic] of (['callback', 'open', 'price', 'open', 'wish', 'open'] as const).entries()) this.talk(w, world, out, new Date(w.now.getTime() - (19 - i * 3.4) * HOUR), random(`new ${i}`), topic);

      const put = async <T extends ObjectLiteral>(m: EntityManager, target: EntityTarget<T>, rows: object[]) => {
        for (let i = 0; i < rows.length; i += 400) await m.insert(target, rows.slice(i, i + 400) as QueryDeepPartialEntity<T>[]);
      };
      const people = [...out.people.values()];
      await put(w.m, Person, people.filter((p) => !old.has(p.id)));
      for (const p of people) if (old.has(p.id)) await w.m.save(p);
      await put(w.m, Talk, out.talks.map((t) => ({ ...t, person: undefined })));
      await put(w.m, Line, out.lines);
      await put(w.m, Visit, out.visits.map((v) => ({ ...v, person: undefined })));
      await put(w.m, Notice, out.notices);
      await w.m.save(Answer, [...world.answers, ...world.open]);
      if (people.some((p) => p.leaveAlone)) await this.knowledge.shop(w);
      await this.letters(w, from);
      w.changed('Home', 'People', 'Talks', 'Visits', 'Answers', 'Team', 'Notices', 'Finder', 'Results');
    });
  }

  private person(w: Work, world: World, out: { people: Map<string, Person> }, r: Random, when: Date, kind: Person['kind']) {
    let name = '';
    do name = `${r.pick(FIRST)} ${r.pick(LAST)}`; while (world.people.some((p) => p.name === name));
    const person = w.m.create(Person, {
      id: randomUUID(), name, phone: `(561) 555-${String(1000 + ((world.people.length * 37 + r.int(0, 36)) % 9000)).padStart(4, '0')}`, email: `${name.toLowerCase().replace(' ', '.')}@example.com`, address: `${r.int(2, 98)} ${r.pick(STREETS)}, ${r.pick(TOWNS)}`,
      face: faceOf(name), kind, channel: r.pick(['PHONE', 'CHAT', 'EMAIL'] as const), want: '', facts: [], asks: [], step: '', stepBy: null, waitingSince: null, leaveAlone: false, firstSeen: when, lastSeen: when,
    });
    world.people.push(person);
    out.people.set(person.id, person);
    return person;
  }
  private visit(w: Work, world: World, out: { visits: Visit[]; talks: Talk[]; lines: Partial<Line>[] }, person: Person, input: { start: Date; minutes: number; title: string; by: Visit['by']; made: Date }, r: Random) {
    const { start, title, by, made } = input;
    const end = new Date(start.getTime() + input.minutes * MINUTE);
    const over = end < w.now;
    const reminded = new Date(Math.max(made.getTime() + MINUTE, start.getTime() - DAY));
    // Most people who are visited soon have already said yes. The others get their reminder now, from the courier.
    const yes = !over && start.getTime() < w.now.getTime() + DAY && r.chance(0.6);
    const visit = w.m.create(Visit, { id: randomUUID(), personId: person.id, title, place: person.address, start, end, by, token: newToken(), createdAt: made, remindedAt: over || yes ? reminded : null, state: over ? 'DONE' : yes ? 'CONFIRMED' : 'BOOKED' });
    out.visits.push(visit);
    world.busy.push({ start, end, personId: person.id });
    w.event('visit.booked', person.id, { visitId: visit.id, personId: person.id, name: person.name, phone: person.phone, email: person.email, title, start: start.toISOString(), label: slotName(start, made, w.shop.timezone), place: visit.place, link: visitLink(visit.token), by }, made);
    if (!over) return;
    // The reminder, and what the person wrote back.
    const talk = w.m.create(Talk, { id: randomUUID(), channel: 'TEXT', personId: person.id, startedAt: reminded, lastAt: reminded, endedAt: reminded, short: 'A reminder of the visit.', ours: true, outcome: 'ANSWERED', marks: [], memory: {}, subject: '', token: newToken() });
    out.talks.push(talk);
    out.lines.push({ talkId: talk.id, who: 'HELPER', text: `Hi ${firstName(person.name)}, this is the AI helper of ${w.shop.name}. We visit you ${slotName(start, reminded, w.shop.timezone)}: ${title}. Is that still good for you?`, at: reminded });
    if (r.chance(0.6)) {
      const back = new Date(Math.min(reminded.getTime() + r.int(3, 200) * MINUTE, start.getTime()));
      Object.assign(talk, { lastAt: back, endedAt: back, short: 'Said yes to the visit.' });
      out.lines.push({ talkId: talk.id, who: 'PERSON', text: r.pick(['Yes, see you then', 'Yes', 'That works, thank you', 'Yes, the gate is open']), at: back }, { talkId: talk.id, who: 'HELPER', text: `Thank you, ${firstName(person.name)}. See you then.`, at: new Date(back.getTime() + 3000) });
    }
  }
  /** The regular work that the crew has planned, also for the days ahead. */
  private jobs(w: Work, world: World, out: Parameters<SampleService['visit']>[2] & { people: Map<string, Person> }, day: string) {
    const r = random(`jobs ${day}`);
    const open = w.shop.hours[weekday(day)];
    if (!open) return;
    const regulars = world.people.filter((p) => p.kind === 'CUSTOMER');
    let minute = open.from + r.int(0, 2) * 60;
    for (let i = r.int(1, 2); i > 0 && minute + 90 <= open.to; i--) {
      const minutes = r.pick([60, 90, 120]);
      const start = at(day, minute, w.shop.timezone);
      const made = new Date(Math.min(w.now.getTime() - r.int(2, 40) * HOUR, start.getTime() - r.int(3, 9) * DAY));
      if (!world.busy.some((b) => b.start.getTime() < start.getTime() + (minutes + 20) * MINUTE && b.end.getTime() > start.getTime() - 20 * MINUTE)) this.visit(w, world, out, r.pick(regulars), { start, minutes, title: r.pick(JOBS), by: 'OWNER', made }, r);
      minute += minutes + r.int(2, 4) * 30;
    }
  }

  private day(w: Work, world: World, out: Parameters<SampleService['jobs']>[2] & { notices: Partial<Notice>[] }, day: string, from: Date) {
    const tz = w.shop.timezone;
    const r = random(`talks ${day}`);
    const ago = Math.round((w.now.getTime() - at(day, 720, tz).getTime()) / DAY);
    // The shop does better from week to week.
    const n = Math.round((13 - Math.min(ago, 120) * 0.055) * WEEK[weekday(day)] * (0.8 + r.next() * 0.45));
    const table = HOURS.flatMap((many, hour) => Array<number>(many).fill(hour));
    const starts = Array.from({ length: n }, () => at(day, r.pick(table) * 60 + r.int(0, 59), tz).getTime() + r.int(0, 59) * 1000).sort((a, b) => a - b);
    for (const [i, start] of starts.entries()) {
      const mine = random(`${day} ${i}`);
      if (start > from.getTime() && start < w.now.getTime() - 5 * MINUTE) this.talk(w, world, out, new Date(start), mine);
    }
  }
  private talk(w: Work, world: World, out: Parameters<SampleService['day']>[2], start: Date, r: Random, topic?: 'wish' | 'price' | 'callback' | 'open') {
    const { shop, now } = w;
    const tz = shop.timezone;
    const age = now.getTime() - start.getTime();
    const channel: Channel = r.pick(['PHONE', 'PHONE', 'PHONE', 'PHONE', 'CHAT', 'CHAT', 'CHAT', 'EMAIL', 'EMAIL']);
    const old = !topic && world.people.length > 20 && r.chance(0.3) ? r.pick(world.people.filter((p) => !p.waitingSince && !p.leaveAlone)) : null;
    const actor = old ?? this.person(w, world, { people: new Map() }, r, start, 'NEW');
    const month = MONTHS[(Number(dayOf(start, tz).slice(5, 7)) + r.int(1, 3)) % 12];
    const fill = (t: string) => t.replace('{size}', `${r.int(3, 9)} by ${r.int(3, 12)}`).replace('{date}', month).replace('{street}', actor.address.split(',')[0]);
    const question = () => r.pick(ANSWERS).ask[r.int(0, 1)];
    // On the phone people say who they are.
    const hello = channel === 'PHONE' && !old ? `Hello, my name is ${actor.name}. ` : r.pick(['Hi, ', 'Hello, ', 'Hi there. ', '']);
    const small = (t: string) => (hello.endsWith(', ') && !/^I\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
    const bye = r.pick(['Thank you, that is all.', 'Thanks, bye', 'Great, thank you', 'Perfect, thanks']);
    const kind = topic ? { wish: 0, price: 0.8, callback: 0.93, open: 1 }[topic] : r.next();
    const wish = r.pick(WISHES);
    const part: Parameters<typeof play>[1] = kind < 0.26
      ? { lines: [hello + small(r.pick(wish.say)), fill(r.pick(wish.more)), ...(r.chance(0.35) ? [question()] : [])], title: wish.title, refuses: !!topic || r.chance(0.15), bye }
      : kind < 0.76 ? { lines: [hello + small(question()), ...(r.chance(0.4) ? [question()] : [])], bye }
      : kind < 0.9 ? { lines: [hello + small(r.pick(PRICES))], bye }
      : kind < 0.96 || age > 3 * DAY ? { lines: [hello + small(r.pick(CALLBACKS))], bye }
      : { lines: [hello + small(topic ? OPEN[Math.floor((now.getTime() - start.getTime()) / (6 * HOUR)) % 3] : r.pick(OPEN))], bye };
    const stops = r.chance(0.004);
    const settings = allHelpers(shop.name).find((h) => h.id === ({ PHONE: 'phone', CHAT: 'chat', EMAIL: 'email', TEXT: 'reminders' } as const)[channel]);
    const team: Team = { ...world.team, helper: { ...world.team.helper, ...settings?.settings, id: 'chat', on: true } };
    const free = freeSlots(start, shop.hours, tz, world.busy.filter((b) => b.end > start));
    const p = play(channel, stops ? { lines: ['Please stop calling me'], bye } : part, { name: actor.name, phone: actor.phone ?? '', email: actor.email ?? '', known: !!old }, team, free, (id) => world.answers.find((a) => a.id === id)?.question ?? '', r);
    const seconds = p.lines[p.lines.length - 1].second;
    if (start.getTime() + seconds * 1000 > now.getTime()) return;

    // Whoever gave no name and no number stays "a visitor of the website".
    const person = old || channel !== 'CHAT' || p.learned.name || p.learned.phone || p.learned.email ? actor : null;
    if (!person) world.people.pop();
    const talk = w.m.create(Talk, {
      id: randomUUID(), channel, personId: person?.id ?? null, startedAt: start, lastAt: new Date(start.getTime() + seconds * 1000), endedAt: new Date(start.getTime() + seconds * 1000 + 2000), subject: channel === 'EMAIL' ? (p.learned.want ? p.learned.want.replace(/^./, (c) => c.toUpperCase()) : 'A question') : '',
      short: p.short, outcome: p.outcome, marks: p.marks, memory: p.memory, closed: !isOpen(start, shop.hours, tz), rating: r.chance(0.12) ? 1 : null, token: newToken(),
    });
    out.talks.push(talk);
    for (const l of p.lines) out.lines.push({ talkId: talk.id, who: l.who, text: l.text, answerId: l.answerId ?? null, at: new Date(start.getTime() + l.second * 1000) });
    const key = person?.id ?? talk.id;
    w.event('talk.started', key, { conversationId: talk.id, personId: person?.id ?? null, channel, closed: talk.closed }, start);
    for (const l of p.lines) {
      const used = l.answerId && world.answers.find((a) => a.id === l.answerId);
      if (!used) continue;
      used.uses++;
      w.event('question.asked', key, { answerId: used.id, question: used.question }, start);
    }
    if (person) {
      if (!old) {
        w.event('person.new', person.id, { personId: person.id, channel }, start);
        // What the person did not say, the shop does not know.
        if (channel !== 'PHONE' && !p.learned.phone) person.phone = null;
        if (channel !== 'EMAIL' && !p.learned.email) person.email = null;
        if (!p.book && !p.learned.facts.some((f) => f.label === 'Address')) person.address = '';
      }
      const facts = new Map([...person.facts, ...p.learned.facts].map((f) => [f.label, f]));
      Object.assign(person, { facts: [...facts.values()], want: p.learned.want ?? person.want, channel, lastSeen: start, ...(p.book && { kind: 'CUSTOMER' }) });
      if (p.learned.want) person.asks = wish.asks;
      if (p.leaveAlone) person.leaveAlone = true;
      if (p.book) this.visit(w, world, out, person, { start: new Date(p.book.start), minutes: 45, title: p.book.title, by: 'HELPER', made: start }, r);
      // Nora calls everybody back within a day.
      if (p.handover && (age < 24 * HOUR || (age < 50 * HOUR && r.chance(0.4)))) {
        Object.assign(person, { waitingSince: talk.lastAt, step: named(p.handover.step, person.name), stepBy: new Date(talk.lastAt.getTime() + 4 * HOUR) });
        out.notices.push({ kind: 'PERSON', title: `${person.name} waits for you`, detail: person.step, href: `/app/conversations/${talk.id}`, at: talk.lastAt });
      }
      out.people.set(person.id, person);
    }
    if (p.question) this.ask(w, world, p.question, talk, person);
    w.event('talk.ended', key, { conversationId: talk.id, personId: person?.id ?? null, channel, seconds, outcome: p.outcome }, talk.lastAt);
  }
  private ask(w: Work, world: World, q: { text: string; quote: string; suggestion: string; source: string }, talk: Talk, person: Person | null) {
    const asker = { personId: person?.id ?? null, name: person?.name ?? 'Website visitor', face: person?.face ?? faceOf(talk.id), channel: talk.channel, at: talk.startedAt.toISOString() };
    const same = world.open.find((a) => a.question === q.text);
    if (same) {
      same.askers = [...same.askers, asker];
      same.quotes = [...new Set([...same.quotes, q.quote])];
      same.updatedAt = talk.startedAt;
    } else world.open.push(w.m.create(Answer, { question: q.text, text: q.suggestion, source: q.source, quotes: [q.quote], askers: [asker], uses: 0, state: 'WAITING', createdAt: talk.startedAt, updatedAt: talk.startedAt }));
  }

  /** What the finder wrote, and which businesses looked at the website. */
  private async letters(w: Work, from: Date) {
    const days = Math.min(21, Math.ceil((w.now.getTime() - from.getTime()) / DAY));
    const today = dayOf(w.now, w.shop.timezone);
    const written = new Set((await w.m.find(Lead, { select: { id: true, business: true } })).map((l) => l.business));
    const leads: Partial<Lead>[] = [];
    const lookups: Partial<Lookup>[] = [];
    for (let n = days; n >= 0; n--) {
      const day = addDays(today, -n);
      const r = random(`letters ${day}`);
      const fresh = r.shuffle(BUSINESSES.filter(([name]) => !written.has(name))).slice(0, n === 0 ? 3 : r.int(0, 2));
      for (const [business, trade, place] of fresh) {
        const when = new Date(Math.min(at(day, r.int(9 * 60, 17 * 60), w.shop.timezone).getTime(), w.now.getTime() - r.int(5, 200) * MINUTE));
        if (when < from) continue;
        written.add(business);
        const state = n < 2 ? 'WAITING' : r.pick(['SENT', 'SENT', 'OPENED', 'OPENED', 'REPLIED', 'SKIPPED'] as const);
        leads.push({ business, trade, place, email: `hello@${business.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example`, reason: REASONS[trade], ...letter(business, trade, place), state, reply: state === 'REPLIED' ? r.pick(REPLIES) : '', at: when });
        if (state !== 'WAITING' && state !== 'SKIPPED') w.event('emails.sent', business, { n: 1 }, when);
      }
      for (let i = r.int(1, 4); i > 0; i--) {
        const when = at(day, r.int(8 * 60, 20 * 60), w.shop.timezone);
        const [business, trade, place] = r.pick(BUSINESSES);
        if (when > from && when < w.now) lookups.push({ business, trade, place, page: r.pick(PAGES), pages: r.int(1, 7), seconds: r.int(20, 420), at: when });
      }
    }
    if (leads.length) await w.m.insert(Lead, leads as QueryDeepPartialEntity<Lead>[]);
    if (lookups.length) await w.m.insert(Lookup, lookups as QueryDeepPartialEntity<Lookup>[]);
  }
}
