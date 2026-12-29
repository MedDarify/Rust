import { firstName } from '../core/words.js';
import { offsetOf } from '../core/time.js';
import type { AnswerView, LeadView, LineView, LookupView, Member, Mini, PersonLine, ShopView, TalkLine, TalkView, VisitView } from '../views.js';
import type { Answer, Lead, Line, Lookup, Person, Shop, Talk, User, Visit } from './entities/index.js';
import { dayOf, minuteOf } from '../core/time.js';
import { VISIT_MINUTES } from '../core/calendar.js';

/** From what the database holds to what the web app shows. */
export const iso = (date: Date) => date.toISOString();
export const memberView = (u: User): Member => ({ id: u.id, name: u.name, email: u.email, role: u.role, job: u.job, phone: u.phone, face: u.face, ring: u.ring, active: u.active });
export const shopView = (s: Shop): ShopView => ({
  name: s.name, owner: firstName(s.owner), timezone: s.timezone, offset: offsetOf(new Date(), s.timezone), phone: s.phone, website: s.website, address: s.address, about: s.about,
  hours: s.hours, info: s.info, rules: s.rules, alerts: s.alerts, plan: s.plan, paused: !!s.pausedAt, sample: s.sample,
});
export const mini = (p: Person): Mini => ({ id: p.id, name: p.name, face: p.face });
export const personLine = (p: Person): PersonLine => ({
  ...mini(p), kind: p.kind, channel: p.channel, want: p.want, step: p.step, stepBy: p.stepBy && iso(p.stepBy), waitingSince: p.waitingSince && iso(p.waitingSince),
  phone: p.phone, email: p.email, leaveAlone: p.leaveAlone, lastSeen: iso(p.lastSeen),
});
export const talkLine = (t: Talk): TalkLine => ({
  id: t.id, person: t.person && mini(t.person), channel: t.channel, live: !t.endedAt, startedAt: iso(t.startedAt), lastAt: iso(t.lastAt),
  seconds: Math.max(1, Math.round((t.lastAt.getTime() - t.startedAt.getTime()) / 1000)), short: t.short, subject: t.subject, outcome: t.outcome, closed: t.closed, test: t.test,
});
export const lineView = (l: Line, t: Talk): LineView => ({ id: l.id, who: l.who, text: l.text, at: iso(l.at), second: Math.max(0, Math.round((l.at.getTime() - t.startedAt.getTime()) / 1000)) });
export const talkView = (t: Talk, lines: Line[]): TalkView => ({ ...talkLine(t), lines: lines.map((l) => lineView(l, t)), marks: t.marks, rating: t.rating, ratingNote: t.ratingNote, taken: t.taken });
export const visitView = (v: Visit, tz: string): VisitView => ({
  id: v.id, person: { ...mini(v.person), phone: v.person.phone }, title: v.title, place: v.place, start: iso(v.start), end: iso(v.end), day: dayOf(v.start, tz), minute: minuteOf(v.start, tz),
  minutes: Math.round((v.end.getTime() - v.start.getTime()) / 60_000) || VISIT_MINUTES, state: v.state, by: v.by, reminded: !!v.remindedAt,
});
export const answerView = (a: Answer): AnswerView => ({ id: a.id, question: a.question, text: a.text, state: a.state, source: a.source, quotes: a.quotes, askers: a.askers, uses: a.uses, updatedAt: iso(a.updatedAt) });
export const leadView = (l: Lead): LeadView => ({ id: l.id, business: l.business, trade: l.trade, place: l.place, email: l.email, reason: l.reason, subject: l.subject, body: l.body, state: l.state, reply: l.reply, at: iso(l.at) });
export const lookupView = (l: Lookup): LookupView => ({ id: l.id, business: l.business, trade: l.trade, place: l.place, page: l.page, pages: l.pages, seconds: l.seconds, at: iso(l.at) });
