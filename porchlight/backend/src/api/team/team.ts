import { Body, Controller, Delete, Get, HttpCode, Injectable, Param, Patch, Post } from '@nestjs/common';
import { Between, In, MoreThan, Not } from 'typeorm';
import { z } from 'zod';
import { addDays, at, DAY, dayOf } from '../../core/time.js';
import { HELPERS, type HelperId } from '../../shared/events.js';
import type { Finder, HelperView, LookupView, PersonLine } from '../../views.js';
import { OwnerOnly } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { id, pick, text, whole } from '../common/fields.js';
import { Check, clash, missing, Uuid } from '../common/problem.js';
import { Desk, type Work } from '../desk/desk.js';
import { Helper, Lead, Lookup, Person, Shop, Talk, Visit } from '../entities/index.js';
import { ANSWER_STATES } from '../entities/talks.js';
import { LEAD_STATES } from '../entities/people.js';
import { HELPER_OF } from '../talks/talks.service.js';
import { iso, leadView, lookupView, personLine } from '../views.js';
import { AnswersService } from './answers.service.js';
import { KnowledgeService } from './knowledge.service.js';

const Change = z.object({ on: z.boolean(), greeting: z.string().trim().max(300), signature: z.string().trim().max(120), book: z.boolean(), askContact: z.boolean(), hoursBefore: whole('the hours', 1, 72) }).partial();
const Rules = z.object({ from: whole('a time', 0, 1439), to: whole('a time', 1, 1440), maxTries: whole('how often', 1, 5), outreach: pick(['ASK', 'AUTO']) }).refine((r) => r.from < r.to, { error: 'The evening has to be later than the morning.', path: ['to'] });
const LeadChange = z.object({ subject: text('a subject'), body: text('a message', 2000) }).partial();
const Leads = z.object({ ids: z.array(id('a business')).min(1, 'Pick at least one.').max(50) });
const NewAnswer = z.object({ question: text('the question', 200), text: text('the answer', 800) });
const AnswerChange = z.object({ question: text('the question', 200), text: z.string().trim().max(800, 'Keep it under 800 characters.'), state: pick(ANSWER_STATES), tell: z.boolean() }).partial();

@Injectable()
export class TeamService {
  constructor(
    private readonly desk: Desk,
    private readonly knowledge: KnowledgeService,
  ) {}

  /** The six helpers, how much each one did in the last seven days, and what it did last. */
  async list(): Promise<HelperView[]> {
    const { timezone: tz } = await this.desk.shop();
    const m = this.desk.db.manager;
    const today = dayOf(new Date(), tz);
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const from = at(days[0], 0, tz);
    const [helpers, talks, leads, lookups, visits] = await Promise.all([
      m.find(Helper),
      m.find(Talk, { where: { startedAt: MoreThan(from), test: false, ours: false }, relations: { person: true }, order: { startedAt: 'DESC' } }),
      m.find(Lead, { where: { state: Not(In(['WAITING', 'SKIPPED'])), at: MoreThan(from) }, order: { at: 'DESC' } }),
      m.find(Lookup, { where: { at: MoreThan(from) }, order: { at: 'DESC' } }),
      m.find(Visit, { where: { remindedAt: MoreThan(from) }, relations: { person: true }, order: { remindedAt: 'DESC' } }),
    ]);
    const view = (h: Helper, dates: Date[], last: HelperView['last']): HelperView => {
      const n = Map.groupBy(dates, (d) => dayOf(d, tz));
      const last7 = days.map((d) => n.get(d)?.length ?? 0);
      return { id: h.id, on: h.on, settings: h.settings, today: last7[6], last7, last };
    };
    return HELPERS.flatMap((id) => {
      const h = helpers.find((x) => x.id === id);
      if (!h) return [];
      if (id === 'finder') return view(h, leads.map((l) => l.at), leads[0] ? { name: leads[0].business, face: null, trade: leads[0].trade, line: leads[0].reply || leads[0].subject, at: iso(leads[0].at) } : null);
      if (id === 'visitors') return view(h, lookups.map((l) => l.at), lookups[0] ? { name: lookups[0].business, face: null, trade: lookups[0].trade, line: `Looked at ${lookups[0].page}`, at: iso(lookups[0].at) } : null);
      if (id === 'reminders') return view(h, visits.map((v) => v.remindedAt ?? v.start), visits[0] ? { name: visits[0].person.name, face: visits[0].person.face, trade: null, line: `${visits[0].state === 'CONFIRMED' ? 'Said yes to' : 'Reminded of'} the visit`, at: iso(visits[0].remindedAt ?? visits[0].start) } : null);
      const own = talks.filter((t) => HELPER_OF[t.channel] === id);
      const last = own[0];
      return view(h, own.map((t) => t.startedAt), last ? { name: last.person?.name ?? 'Website visitor', face: last.person?.face ?? null, trade: null, line: last.short, at: iso(last.startedAt) } : null);
    });
  }
  change(id: HelperId, { on, ...settings }: z.infer<typeof Change>) {
    return this.desk.work(async (w) => {
      const helper = await w.m.findOneBy(Helper, { id });
      if (!helper) throw missing('helper');
      if (on !== undefined) helper.on = on;
      helper.settings = { ...helper.settings, ...settings };
      await w.m.save(helper);
      this.knowledge.helper(w, helper);
      w.changed('Team');
      return { ok: true };
    });
  }
  async rules(rules: z.infer<typeof Rules>) {
    await this.desk.work(async (w) => {
      await w.m.update(Shop, { id: 1 }, { rules });
      await this.knowledge.shop(w);
      w.changed('Shop', 'Team');
    });
    this.desk.forget();
    return { ok: true };
  }
  async alone(): Promise<PersonLine[]> {
    return (await this.desk.db.getRepository(Person).find({ where: { leaveAlone: true }, order: { lastSeen: 'DESC' } })).map(personLine);
  }

  // ---- The finder: letters to businesses nearby. ----

  async finder(): Promise<Finder> {
    const leads = await this.desk.db.getRepository(Lead).find({ order: { at: 'DESC' }, take: 200 });
    const counts = Object.fromEntries(LEAD_STATES.map((s) => [s, leads.filter((l) => l.state === s).length])) as Finder['counts'];
    return { counts, leads: leads.map(leadView) };
  }
  async editLead(id: string, input: { subject?: string; body?: string }) {
    return this.desk.work(async (w) => {
      const { affected } = await w.m.update(Lead, { id, state: 'WAITING' }, input);
      if (!affected) throw clash('This letter was already sent.');
      w.changed('Finder');
      return { ok: true };
    });
  }
  /** Hands letters to the courier. It sends them inside the allowed hours. */
  send(ids: string[]) {
    return this.desk.work(async (w) => {
      if (w.shop.pausedAt) throw clash('Your team has a break. Turn the lights on first.');
      const leads = await w.m.findBy(Lead, { id: In(ids), state: 'WAITING' });
      this.post(w, leads);
      return { sent: leads.length };
    });
  }
  private post(w: Work, leads: Lead[]) {
    for (const l of leads) w.order(`lead:${l.id}`, { ref: `lead:${l.id}`, kind: 'OUTREACH', personId: null, name: l.business, via: 'EMAIL', to: l.email, subject: l.subject, text: l.body });
    w.changed('Finder');
  }
  skip(ids: string[]) {
    return this.desk.work(async (w) => {
      const { affected } = await w.m.update(Lead, { id: In(ids), state: 'WAITING' }, { state: 'SKIPPED' });
      w.changed('Finder');
      return { skipped: affected ?? 0 };
    });
  }
  async lookups(): Promise<{ lookups: LookupView[]; week: number; before: number }> {
    const repo = this.desk.db.getRepository(Lookup);
    const { timezone: tz } = await this.desk.shop();
    const from = at(addDays(dayOf(new Date(), tz), -6), 0, tz); // the same seven days as in the list of helpers
    const [list, week, before] = await Promise.all([repo.find({ order: { at: 'DESC' }, take: 60 }), repo.countBy({ at: MoreThan(from) }), repo.countBy({ at: Between(new Date(from.getTime() - 7 * DAY), from) })]);
    return { lookups: list.map(lookupView), week, before };
  }
  /** The finder writes a letter to a business that looked at the website. It waits for a yes like all others. */
  invite(id: string) {
    return this.desk.work(async (w) => {
      const seen = await w.m.findOneBy(Lookup, { id });
      if (!seen) throw missing('visit');
      const email = `hello@${seen.business.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example`;
      if (await w.m.existsBy(Lead, { email, state: 'WAITING' })) throw clash(`A letter to ${seen.business} already waits for you.`);
      const lead = await w.m.save(w.m.create(Lead, { business: seen.business, trade: seen.trade, place: seen.place, email, reason: `Looked at ${seen.page} on your website`, subject: `The garden of ${seen.business}`, body: `Hello,\n\nI am the AI helper of ${w.shop.name}. We take care of gardens and outdoor places in ${seen.place}. If ${seen.business} plans something outside, ${w.shop.owner.split(' ')[0]} would be happy to come by and have a look. The visit is free.\n\nIf you would rather not hear from us, answer with "no" and we will not write again.\n\n${w.shop.name}`, at: w.now }));
      if (w.shop.rules.outreach === 'AUTO') this.post(w, [lead]);
      w.changed('Finder');
      return { id: lead.id };
    });
  }
}

@Controller('team')
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get() list() {
    return this.team.list();
  }
  @OwnerOnly() @Takes(Change) @Patch('helpers/:id') change(@Param('id') id: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    if (!HELPERS.includes(id as HelperId)) throw missing('helper');
    return this.team.change(id as HelperId, body);
  }
  /** When the helpers may write to people, how often, and what the finder may do alone. */
  @OwnerOnly() @Takes(Rules) @Patch('rules') rules(@Body(new Check(Rules)) body: z.infer<typeof Rules>) {
    return this.team.rules(body);
  }
  /** People who do not want to hear from the shop. */
  @Get('alone') alone() {
    return this.team.alone();
  }
  @Get('finder') finder() {
    return this.team.finder();
  }
  @Takes(LeadChange) @Patch('finder/:id') edit(@Param('id', Uuid) id: string, @Body(new Check(LeadChange)) body: z.infer<typeof LeadChange>) {
    return this.team.editLead(id, body);
  }
  @Takes(Leads) @HttpCode(200) @Post('finder/send') send(@Body(new Check(Leads)) body: z.infer<typeof Leads>) {
    return this.team.send(body.ids);
  }
  @Takes(Leads) @HttpCode(200) @Post('finder/skip') skip(@Body(new Check(Leads)) body: z.infer<typeof Leads>) {
    return this.team.skip(body.ids);
  }
  /** Businesses that looked at the website. */
  @Get('lookups') lookups() {
    return this.team.lookups();
  }
  @Post('lookups/:id/letter') invite(@Param('id', Uuid) id: string) {
    return this.team.invite(id);
  }
}

@Controller('answers')
export class AnswersController {
  constructor(private readonly answers: AnswersService) {}

  @Get() list() {
    return this.answers.list();
  }
  @Takes(NewAnswer) @Post() add(@Body(new Check(NewAnswer)) body: z.infer<typeof NewAnswer>) {
    return this.answers.add(body);
  }
  /** Say yes to an answer, change it, or refuse it. With `tell`, everybody who asked gets it as a text or an email. */
  @Takes(AnswerChange) @Patch(':id') change(@Param('id', Uuid) id: string, @Body(new Check(AnswerChange)) body: z.infer<typeof AnswerChange>) {
    return this.answers.change(id, body);
  }
  @Delete(':id') remove(@Param('id', Uuid) id: string) {
    return this.answers.remove(id);
  }
}
