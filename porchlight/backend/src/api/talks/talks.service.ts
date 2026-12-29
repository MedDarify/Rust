import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Brackets, IsNull, LessThan } from 'typeorm';
import { isOpen, slotName } from '../../core/calendar.js';
import { pickUp } from '../../core/defaults.js';
import { newToken } from '../../core/secrets.js';
import { tell } from '../../core/talk.js';
import { MINUTE } from '../../core/time.js';
import { firstName, isNobody, named } from '../../core/words.js';
import { CHANNELS, type Channel, type Dead, type Heard, type HelperId, type Reply, type Report, TOPICS, type Who } from '../../shared/events.js';
import type { Outcome, Talks, TalkView, VisitorTalk } from '../../views.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { like } from '../common/fields.js';
import { clash, missing } from '../common/problem.js';
import { Desk, type Work } from '../desk/desk.js';
import { Helper, Lead, Line, Person, Talk, Visit } from '../entities/index.js';
import { PeopleService } from '../people/people.service.js';
import { AnswersService } from '../team/answers.service.js';
import { lineView, talkLine, talkView } from '../views.js';

const PAGE = 30;
/** A talk without a new line for this long is over. */
const QUIET = Number(process.env.TALK_QUIET_MINUTES ?? 5) * MINUTE;
export const HELPER_OF: Record<Channel, HelperId> = { PHONE: 'phone', CHAT: 'chat', EMAIL: 'email', TEXT: 'reminders' };
type Start = { channel: Channel; test?: boolean; subject?: string; name?: string; phone?: string; email?: string };

@Injectable()
export class TalksService implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  constructor(
    private readonly desk: Desk,
    private readonly people: PeopleService,
    private readonly calendar: CalendarService,
    private readonly answers: AnswersService,
  ) {}
  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.sweep().catch((e) => new Logger('Talks').warn(String(e))), 20_000);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  // ---- What the person on the other side does ----

  async start(input: Start) {
    return this.desk.work(async (w) => {
      const { channel, test = false } = input;
      const person = test ? null : await this.people.known(w.m, input);
      const talk = await w.m.save(w.m.create(Talk, { channel, test, person, personId: person?.id ?? null, subject: input.subject ?? '', startedAt: w.now, lastAt: w.now, closed: !isOpen(w.now, w.shop.hours, w.shop.timezone), token: newToken() }));
      if (!test) w.event('talk.started', person?.id ?? talk.id, { conversationId: talk.id, personId: person?.id ?? null, channel, closed: talk.closed });
      if (!person && !test && (input.phone || input.email)) await this.link(w, talk, input);
      if (channel === 'PHONE' && !w.shop.pausedAt) {
        const phone = await w.m.findOneBy(Helper, { id: 'phone', on: true });
        if (phone) await this.say(w, talk, 'HELPER', pickUp(phone.settings.greeting));
      }
      w.talk(talk.id, 'Home', 'Team');
      return talk;
    });
  }
  /** Somebody said or wrote something. */
  hear(id: string, text: string) {
    return this.desk.work(async (w) => {
      const talk = await w.m.findOne(Talk, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!talk) throw missing('conversation');
      if (talk.endedAt) throw clash('This conversation is over. Start a new one.');
      await w.m.insert(Line, { talkId: talk.id, who: 'PERSON', text, at: w.now });
      talk.lastAt = w.now;
      await this.think(w, talk);
      await w.m.save(talk);
      w.talk(talk.id);
    });
  }

  /** Asks the helper for an answer to what was said since the last one. */
  private async think(w: Work, talk: Talk) {
    // One answer at a time. What the person adds meanwhile comes next, with the newest memory.
    if (talk.taken || talk.asking) return;
    const all = await w.m.find(Line, { where: { talkId: talk.id }, order: { seq: 'ASC' } });
    // The order of the lines is not enough: something can be written while the answer to the line before is on its way.
    const open = all.filter((l) => l.who === 'PERSON' && BigInt(l.seq) > BigInt(talk.upTo));
    if (!open.length) return;
    talk.upTo = open[open.length - 1].seq;
    const helper = await w.m.findOneBy(Helper, { id: HELPER_OF[talk.channel] });
    if (w.shop.pausedAt || !helper?.on) return this.nobody(w, talk, 'The AI helpers have a break right now.');
    const person = talk.personId ? await w.m.findOneBy(Person, { id: talk.personId }) : null;
    const message = open[open.length - 1];
    const data: Heard['data'] = {
      conversationId: talk.id, messageId: message.id, channel: talk.channel, text: open.map((l) => l.text).join('\n'), ...(talk.subject && { subject: talk.subject }),
      history: all.filter((l) => !open.includes(l)).slice(-20).map((l) => ({ who: l.who, text: l.text })),
      memory: talk.memory,
      person: { name: person && !isNobody(person.name) ? person.name : null, phone: person?.phone ?? null, email: person?.email ?? null },
      free: await this.calendar.free(w),
    };
    talk.asking = message.id;
    w.send({ topic: TOPICS.messages, key: talk.id, id: message.id, type: 'heard', at: w.now, data });
  }
  /** No helper can answer, so a person has to. */
  private async nobody(w: Work, talk: Talk, why: string) {
    const owner = firstName(w.shop.owner);
    if (!talk.test) {
      const person = talk.personId ? await w.m.findOneBy(Person, { id: talk.personId }) : await this.link(w, talk, {});
      if (person) await this.wait(w, person, isNobody(person.name) ? 'Answer them' : `Answer ${firstName(person.name)}`, [], talk);
    }
    talk.outcome = 'HANDED';
    talk.short ||= 'Waits for an answer from you.';
    await this.say(w, talk, 'HELPER', `${why} ${owner} will answer you personally. Please leave your phone number or email if we don't have it yet.`);
  }
  private async say(w: Work, talk: Talk, who: Who, text: string, answerId: string | null = null) {
    const line = await w.m.save(w.m.create(Line, { talkId: talk.id, who, text, answerId, at: w.now }));
    talk.lastAt = w.now;
    if (talk.test || (talk.channel !== 'EMAIL' && talk.channel !== 'TEXT') || !talk.personId) return line;
    // A letter or a text has to be sent. In a call or a chat the person is there and hears it.
    const person = await w.m.findOneByOrFail(Person, { id: talk.personId });
    const via = talk.channel;
    const to = via === 'EMAIL' ? person.email : person.phone;
    if (to) w.order(line.id, { ref: `line:${line.id}`, kind: 'REPLY', personId: person.id, name: person.name, via, to, text, ...(via === 'EMAIL' && { subject: `Re: ${talk.subject || 'Your message'}` }) });
    return line;
  }
  /** From now on we know who this is. */
  private async link(w: Work, talk: Talk, found: { name?: string; phone?: string; email?: string }) {
    const person = await this.people.known(w.m, found) ?? await this.people.meet(w, found, talk.channel);
    talk.personId = person.id;
    talk.person = person;
    await w.m.update(Talk, { id: talk.id }, { personId: person.id });
    return person;
  }
  private async wait(w: Work, person: Person, step: string, asks: string[], talk: Talk) {
    const isNew = !person.waitingSince;
    Object.assign(person, { waitingSince: person.waitingSince ?? w.now, step, stepBy: new Date(w.now.getTime() + 4 * 60 * MINUTE), asks: [...new Set([...person.asks, ...asks])].slice(-5) });
    await w.m.save(person);
    if (isNew) await w.notice('PERSON', `${person.name} waits for you`, step, `/app/conversations/${talk.id}`, 'waiting');
    w.changed('People', 'Home');
  }

  // ---- What a helper answers. It comes from Kafka. ----

  apply(reply: Reply) {
    const r = reply.data;
    return this.desk.once(reply.id, async (w) => {
      const talk = await w.m.findOne(Talk, { where: { id: r.conversationId }, lock: { mode: 'pessimistic_write' } });
      if (!talk) return;
      talk.asking = null;
      if (talk.taken || talk.endedAt) {
        // Someone from the shop was faster, or the person hung up.
        await w.m.save(talk);
        return;
      }
      const second = Math.round((w.now.getTime() - talk.startedAt.getTime()) / 1000);
      const answer = r.answerId && !talk.test ? await this.answers.used(w, r.answerId) : null;
      if (answer) w.event('question.asked', talk.personId ?? talk.id, { answerId: answer.id, question: answer.question });
      let person = talk.personId ? await w.m.findOneBy(Person, { id: talk.personId }) : null;
      let { text, memory } = r;
      let booked: string | undefined;
      if (!talk.test) {
        const learned = r.learned ?? {};
        // What was said before we knew who it is waits in the memory of the talk.
        memory = { ...memory, facts: [...(memory.facts ?? []), ...(learned.facts ?? [])] };
        if (!person && (learned.name || learned.phone || learned.email || r.handover || r.book || r.leaveAlone)) person = await this.link(w, talk, learned);
        else if (person && (learned.phone || learned.email)) person = await this.same(w, talk, person, learned);
        if (person) {
          if (learned.name && isNobody(person.name)) {
            person.name = learned.name;
            person.step = named(person.step, person.name);
            talk.marks = talk.marks.map((m) => ({ ...m, label: named(m.label, learned.name) }));
          }
          person.phone ??= learned.phone ?? null;
          person.email ??= learned.email ?? null;
          person.want = memory.want ?? person.want;
          for (const fact of memory.facts ?? []) person.facts = [...person.facts.filter((f) => f.label !== fact.label), fact];
          person.address ||= memory.facts?.find((f) => f.label === 'Address')?.value ?? '';
          memory = { ...memory, facts: [] };
          person.channel = talk.channel;
          person.lastSeen = w.now;
          await w.m.save(person);
        }
        if (r.book && person) {
          const visit = await this.calendar.book(w, person, { start: new Date(r.book.start), title: r.book.title, by: 'HELPER' });
          if (visit) {
            booked = slotName(visit.start, w.now, w.shop.timezone);
            if (person.kind === 'NEW') await w.m.update(Person, { id: person.id }, { kind: 'CUSTOMER' });
          } else {
            // Two people wanted the same hour, and the other one was faster.
            const free = await this.calendar.free(w);
            memory = { ...memory, booked: undefined, offered: free };
            text = `I am sorry, that time was taken a moment ago. The next free times are ${free.map((s) => s.label).join(', ')}. Which one suits you?`;
          }
        }
        if (r.question) await this.answers.ask(w, r.question, talk, person);
        if (r.handover && person) await this.wait(w, person, named(r.handover.step, person.name), r.handover.ask, talk);
        if (r.leaveAlone && person) await this.people.leaveAlone(w, person, true);
        w.changed('People');
      } else if (r.book) booked = slotName(new Date(r.book.start), w.now, w.shop.timezone);
      Object.assign(talk, { memory }, tell(talk, { ...r, memory, ...(r.handover && person && { handover: { ...r.handover, step: named(r.handover.step, person.name) } }) }, { second, question: answer?.question, booked }));
      await this.say(w, talk, 'HELPER', text, answer?.id ?? null);
      if (r.end) this.close(w, talk);
      else await this.think(w, talk);
      await w.m.save(talk);
      w.talk(talk.id, 'Home', 'Team');
    });
  }
  /** The caller gives a number that we already know: it is the same person, so two entries become one. */
  private async same(w: Work, talk: Talk, person: Person, learned: { phone?: string; email?: string }) {
    const known = await this.people.known(w.m, learned);
    if (!known || known.id === person.id || person.firstSeen < talk.startedAt) return person;
    await w.m.update(Talk, { personId: person.id }, { personId: known.id });
    await w.m.update(Visit, { personId: person.id }, { personId: known.id });
    Object.assign(known, { waitingSince: known.waitingSince ?? person.waitingSince, step: known.step || person.step, stepBy: known.stepBy ?? person.stepBy, facts: [...known.facts.filter((f) => !person.facts.some((p) => p.label === f.label)), ...person.facts], want: person.want || known.want });
    await w.m.save(known);
    await w.m.delete(Person, { id: person.id });
    Object.assign(talk, { personId: known.id, person: known });
    return known;
  }
  private close(w: Work, talk: Talk) {
    talk.endedAt = w.now;
    if (!talk.test) w.event('talk.ended', talk.personId ?? talk.id, { conversationId: talk.id, personId: talk.personId, channel: talk.channel, seconds: Math.round((talk.lastAt.getTime() - talk.startedAt.getTime()) / 1000), outcome: talk.outcome });
    w.changed('Results');
  }
  end(id: string) {
    return this.desk.work(async (w) => {
      const talk = await w.m.findOne(Talk, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!talk) throw missing('conversation');
      if (talk.endedAt) return { ok: true };
      this.close(w, talk);
      await w.m.save(talk);
      w.talk(talk.id, 'Home');
      return { ok: true };
    });
  }
  private async sweep() {
    if (!(await this.desk.find())) return;
    const quiet = await this.desk.db.getRepository(Talk).find({ where: { endedAt: IsNull(), asking: IsNull(), lastAt: LessThan(new Date(Date.now() - QUIET)) }, select: { id: true }, take: 50 });
    for (const { id } of quiet) await this.end(id);
    await this.calendar.close();
  }

  /** The courier sent something. Texts to a person also stand in their conversations. */
  report(report: Report) {
    const { ref, kind, personId, text, to, name } = report.data;
    const [what, id] = ref.split(':');
    return this.desk.once(report.id, async (w) => {
      if (report.type === 'sent' && what === 'visit') await w.m.update(Visit, { id }, { remindedAt: w.now });
      if (report.type === 'sent' && what === 'lead') {
        await w.m.update(Lead, { id }, { state: 'SENT', at: w.now });
        w.event('emails.sent', to, { n: 1 });
        w.changed('Finder');
      }
      if (report.type === 'stopped' && kind !== 'ALERT') {
        if (what === 'lead') await w.m.update(Lead, { id }, { state: 'SKIPPED' });
        await w.notice('TEAM', `Not sent to ${name}`, report.data.why ?? '', what === 'lead' ? '/app/team/letters' : personId ? `/app/people/${personId}` : '/app/team');
      }
      if (report.type === 'sent' && personId && (kind === 'REMINDER' || kind === 'NEWS') && (await w.m.existsBy(Person, { id: personId }))) {
        const channel: Channel = report.data.via === 'EMAIL' ? 'EMAIL' : 'TEXT';
        const talk = await w.m.save(w.m.create(Talk, { channel, personId, ours: true, startedAt: w.now, lastAt: w.now, endedAt: w.now, subject: report.data.subject ?? '', short: kind === 'REMINDER' ? 'A reminder of the visit.' : 'The answer to their question.', token: newToken() }));
        await w.m.insert(Line, { talkId: talk.id, who: 'HELPER', text, at: w.now });
        w.talk(talk.id);
      }
      w.changed('Visits', 'Team', 'Home');
    });
  }
  /** No helper could handle the line, also after three tries. Nobody should wait for nothing, so the owner gets it. */
  dead(dead: Dead) {
    const { message, topic, error } = dead.data;
    return this.desk.once(`dead:${dead.id}`, async (w) => {
      if (topic === TOPICS.messages && message) {
        const talk = await w.m.findOne(Talk, { where: { id: (message as Heard).data.conversationId }, lock: { mode: 'pessimistic_write' } });
        if (talk && !talk.endedAt) {
          talk.asking = null;
          await this.nobody(w, talk, 'I cannot answer this right now.');
          await w.m.save(talk);
          w.talk(talk.id);
        }
      }
      await w.notice('TEAM', 'A message could not be handled', `${topic}: ${error}`.slice(0, 300), '/app/settings/scenes');
      w.changed('Scenes');
    });
  }

  // ---- What the shop sees and does ----

  async list(q: string, channel: Channel | 'ALL', outcome: Outcome | 'ALL', page: number): Promise<Talks> {
    const base = () => {
      const find = this.desk.db.getRepository(Talk).createQueryBuilder('t').leftJoinAndSelect('t.person', 'p').where('NOT t.test');
      if (outcome !== 'ALL') find.andWhere('t.outcome = :outcome', { outcome });
      if (q) find.andWhere(new Brackets((b) => b.where('p.name ILIKE :q').orWhere('t.short ILIKE :q').orWhere('t.subject ILIKE :q').orWhere('EXISTS (SELECT 1 FROM line l WHERE l.talk_id = t.id AND l.text ILIKE :q)')), { q: like(q) });
      return find;
    };
    const find = base();
    if (channel !== 'ALL') find.andWhere('t.channel = :channel', { channel });
    // What the shop sent by itself has a list of its own.
    else find.andWhere('NOT t.ours');
    const [talks, rows] = await Promise.all([
      // Talks that are going on come first.
      find.addSelect('CASE WHEN t.ended_at IS NULL THEN 0 ELSE 1 END', 'rank').orderBy('rank').addOrderBy('t.startedAt', 'DESC').skip(page * PAGE).take(PAGE).getMany(),
      base().select('t.channel', 'channel').addSelect('count(*)::int', 'n').addSelect('count(*) FILTER (WHERE NOT t.ours)::int', 'theirs').groupBy('t.channel').getRawMany<{ channel: Channel; n: number; theirs: number }>(),
    ]);
    const counts = { ALL: rows.reduce((n, r) => n + r.theirs, 0), ...Object.fromEntries(CHANNELS.map((c) => [c, rows.find((r) => r.channel === c)?.n ?? 0])) } as Talks['counts'];
    return { counts, talks: talks.map(talkLine) };
  }
  async one(id: string): Promise<TalkView> {
    const m = this.desk.db.manager;
    const [talk, lines] = await Promise.all([m.findOne(Talk, { where: { id }, relations: { person: true } }), m.find(Line, { where: { talkId: id }, order: { seq: 'ASC' } })]);
    if (!talk) throw missing('conversation');
    return talkView(talk, lines);
  }
  async rate(id: string, rating: number | null, note: string) {
    const { affected } = await this.desk.db.getRepository(Talk).update({ id }, { rating, ratingNote: note });
    if (!affected) throw missing('conversation');
    return { ok: true };
  }
  /** A person of the shop answers. From then on the helper stays quiet in this conversation. */
  answer(id: string, text: string) {
    return this.desk.work(async (w) => {
      const talk = await w.m.findOne(Talk, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!talk) throw missing('conversation');
      if (talk.endedAt && talk.channel !== 'EMAIL' && talk.channel !== 'TEXT') throw clash('This conversation is over.');
      Object.assign(talk, { taken: true, asking: null });
      talk.upTo = (await this.say(w, talk, 'OWNER', text)).seq;
      await w.m.save(talk);
      w.talk(talk.id);
      return { ok: true };
    });
  }
  hand(id: string, taken: boolean) {
    return this.desk.work(async (w) => {
      const talk = await w.m.findOne(Talk, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!talk) throw missing('conversation');
      if (talk.endedAt) throw clash('This conversation is over.');
      talk.taken = taken;
      if (taken) talk.asking = null;
      else await this.think(w, talk);
      await w.m.save(talk);
      w.talk(talk.id);
      return { ok: true };
    });
  }

  // ---- What the person on the other side sees ----

  async byToken(token: string) {
    const talk = await this.desk.db.getRepository(Talk).findOneBy({ token });
    if (!talk) throw missing('conversation');
    return talk;
  }
  async visitor(token: string): Promise<VisitorTalk> {
    const talk = await this.byToken(token);
    const lines = await this.desk.db.getRepository(Line).find({ where: { talkId: talk.id }, order: { seq: 'ASC' } });
    return { token, live: !talk.endedAt, typing: !!talk.asking, channel: talk.channel, lines: lines.map((l) => lineView(l, talk)) };
  }
}
