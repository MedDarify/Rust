import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BillingService } from '../billing/billing.service.js';
import { ClockService } from '../common/clock.service.js';
import { like } from '../common/fields.js';
import { claimNo, mrn, percent, plural, usd } from '../core/money.js';
import { type Area, can } from '../core/permissions.js';
import { nursesNeeded } from '../core/agents.js';
import { clock, DAY, dayName } from '../core/time.js';
import type { User } from '../entities/index.js';
import { BedsService } from '../flow/beds.service.js';
import { StaffService } from '../staff/staff.service.js';

export type Answer = { text: string; rows: { label: string; value: string; href?: string }[]; sources: string[]; link?: { href: string; label: string } };
type Topic = { area: Area; words: RegExp; answer: (q: string) => Promise<Answer> };

/**
 * Answers questions from the live numbers. It looks for key words, there is no language model
 * behind it, so it can say "I don't know" but never makes up a number.
 */
@Injectable()
export class AskService {
  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly beds: BedsService,
    private readonly billing: BillingService,
    private readonly staff: StaffService,
  ) {}

  private readonly topics: Topic[] = [
    { area: 'clinical', words: /\b(labs?|results?|samples?|sign)\b/i, answer: () => this.labs() },
    { area: 'staff', words: /\b(nurses?|shifts?|short|staff(ing)?|overtime)\b/i, answer: () => this.nurses() },
    { area: 'flow', words: /\b(beds?|wards?|full|occup\w*|discharg\w*|cleaning)\b/i, answer: () => this.bedAnswer() },
    { area: 'claims', words: /\b(den(y|ied|ials?)|appeals?)\b/i, answer: () => this.denied() },
    { area: 'claims', words: /\b(claims?|collect\w*|money|paid|payments?|revenue|unpaid|owe\w*|billing)\b/i, answer: () => this.money() },
    { area: 'schedule', words: /\b(no.?shows?|miss(ed)?|cancel\w*)\b/i, answer: () => this.noShows() },
    { area: 'schedule', words: /\b(wait\w*|queue|late)\b/i, answer: () => this.waits() },
    { area: 'schedule', words: /\b(doctors?|available|free|busy)\b/i, answer: () => this.doctors() },
    { area: 'schedule', words: /\b(today|visits?|appointments?|schedule|next|tomorrow)\b/i, answer: (q) => this.visits(/tomorrow/i.test(q)) },
  ];

  async ask(user: User, question: string): Promise<Answer> {
    const hits = this.topics.filter((t) => t.words.test(question));
    const topic = hits.find((t) => can(user.role, t.area));
    if (topic) return topic.answer(question);
    if (hits.length) return { text: 'Your role does not include that information. Ask an admin if you need it.', rows: [], sources: [] };
    const person = can(user.role, 'patients') ? await this.patient(question) : null;
    return person ?? { text: 'I can’t answer that. I know about beds, visits, waits, doctors, nurses, labs, claims and payments, or type the name of a patient.', rows: [], sources: [] };
  }

  private async patient(question: string): Promise<Answer | null> {
    const words = question.replace(/[^\p{L}\s'-]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && /^\p{Lu}/u.test(w));
    const name = words.slice(-2).join(' ') || question.trim();
    if (name.length < 3) return null;
    const rows = await this.db.query<{ id: string; name: string; number: number }[]>(`SELECT id, name, number FROM patients WHERE name ILIKE $1 ORDER BY name LIMIT 5`, [like(name)]);
    if (rows.length === 0) return null;
    return { text: rows.length === 1 ? 'I found this patient.' : `I found ${rows.length} patients with that name.`, rows: rows.map((r) => ({ label: r.name, value: mrn(r.number), href: `/app/patients/${r.id}` })), sources: ['Patients'] };
  }

  private async bedAnswer(): Promise<Answer> {
    const wards = await this.beds.wards();
    const total = wards.reduce((s, w) => s + w.total, 0);
    const taken = wards.reduce((s, w) => s + w.taken, 0);
    const free = wards.reduce((s, w) => s + w.free, 0);
    if (total === 0) return { text: 'There are no beds yet. Add a ward in the settings.', rows: [], sources: ['Beds'] };
    const rows = [...wards].sort((a, b) => b.taken / b.total - a.taken / a.total);
    return { text: `${percent(taken, total)}% of beds are taken: ${taken} of ${total}. ${plural(free, 'bed')} ${free === 1 ? 'is' : 'are'} free now. ${rows[0].name} is the fullest ward.`, rows: rows.map((w) => ({ label: w.name, value: `${w.taken} of ${w.total}, ${w.free} free` })), sources: ['Beds, live'], link: { href: '/app/flow?tab=beds', label: 'Open the bed map' } };
  }

  private async labs(): Promise<Answer> {
    const [r] = await this.db.query<{ open: number; sign: number; urgent: number }[]>(`SELECT count(*) FILTER (WHERE status IN ('ORDERED', 'COLLECTED', 'IN_LAB'))::int AS open, count(*) FILTER (WHERE status = 'RESULTED')::int AS sign, count(*) FILTER (WHERE status IN ('ORDERED', 'COLLECTED', 'IN_LAB') AND priority = 'URGENT')::int AS urgent FROM lab_orders`);
    return { text: `${plural(r.sign, 'result')} ${r.sign === 1 ? 'is' : 'are'} waiting for a signature. ${plural(r.open, 'order')} ${r.open === 1 ? 'is' : 'are'} still on the way, ${r.urgent} of them urgent.`, rows: [], sources: ['Lab orders'], link: { href: '/app/labs?show=sign', label: 'Sign results' } };
  }

  private async nurses(): Promise<Answer> {
    const { tz } = await this.clock.today();
    const { slots, wards } = await this.staff.openWork();
    const gaps = slots.flatMap((s) => {
      const w = wards.find((x) => x.id === s.unitId)!;
      const short = nursesNeeded(w.patients, w.ratio) - s.scheduled;
      return short > 0 ? [{ label: `${w.name}, ${dayName(s.startsAt, tz)}, ${clock(s.startsAt, tz)}`, value: `${plural(short, 'nurse')} short` }] : [];
    });
    return { text: gaps.length ? `${plural(gaps.length, 'shift')} in the next three days ${gaps.length === 1 ? 'has' : 'have'} too few nurses.` : 'Every shift in the next three days has enough nurses.', rows: gaps.slice(0, 6), sources: ['Shifts', 'Beds, live'], link: { href: '/app/staff?tab=shifts', label: 'Open the shift plan' } };
  }

  private async denied(): Promise<Answer> {
    const { now, tz } = await this.clock.today();
    const rows = await this.db.query<{ id: string; number: number; cents: number; reason: string; by: Date }[]>(`SELECT id, number, amount_cents AS cents, denial_reason AS reason, appeal_by AS "by" FROM claims WHERE status = 'DENIED' AND appeal_by > $1 ORDER BY appeal_by`, [now]);
    if (rows.length === 0) return { text: 'There are no denied claims to answer.', rows: [], sources: ['Claims'] };
    return { text: `${plural(rows.length, 'denied claim')} can still be appealed, worth ${usd(rows.reduce((s, r) => s + r.cents, 0))}. The first deadline is ${dayName(rows[0].by, tz)}.`, rows: rows.slice(0, 5).map((r) => ({ label: `${claimNo(r.number)}, ${r.reason.toLowerCase()}`, value: usd(r.cents), href: `/app/billing/${r.id}` })), sources: ['Claims'], link: { href: '/app/billing?show=denied', label: 'See denied claims' } };
  }

  private async money(): Promise<Answer> {
    const s = await this.billing.summary();
    return { text: `${usd(s.collected.cents)} came in over the last 30 days${s.collected.change === null ? '' : `, ${Math.abs(s.collected.change)}% ${s.collected.change >= 0 ? 'more' : 'less'} than the 30 days before`}. ${plural(s.open.count, 'claim')} worth ${usd(s.open.cents)} ${s.open.count === 1 ? 'is' : 'are'} unpaid.`, rows: s.aging.map((a) => ({ label: a.label, value: usd(a.cents) })), sources: ['Payments', 'Claims'], link: { href: '/app/billing', label: 'Open billing' } };
  }

  private async noShows(): Promise<Answer> {
    const { now } = await this.clock.today();
    const rows = await this.db.query<{ name: string; missed: number; all: number }[]>(`SELECT d.name, count(*) FILTER (WHERE a.status = 'NO_SHOW')::int AS missed, count(*)::int AS "all" FROM appointments a JOIN departments d ON d.id = a.department_id WHERE a.starts_at > $1 AND a.starts_at < $2 AND a.status <> 'CANCELLED' GROUP BY 1`, [new Date(now.getTime() - 30 * DAY), now]);
    const missed = rows.reduce((s, r) => s + r.missed, 0);
    const all = rows.reduce((s, r) => s + r.all, 0);
    return { text: `${percent(missed, all)}% of visits were no-shows in the last 30 days: ${missed} of ${all.toLocaleString('en-US')}.`, rows: rows.sort((a, b) => b.missed / b.all - a.missed / a.all).map((r) => ({ label: r.name, value: `${percent(r.missed, r.all)}%` })), sources: ['Schedule, 30 days'], link: { href: '/app/schedule', label: 'Open the schedule' } };
  }

  private async waits(): Promise<Answer> {
    const { now, from, tz } = await this.clock.today();
    const rows = await this.db.query<{ name: string; since: Date; id: string }[]>(`SELECT p.name, p.id, a.checked_in_at AS since FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE a.status = 'CHECKED_IN' AND a.starts_at >= $1 ORDER BY a.checked_in_at`, [from]);
    const [avg] = await this.db.query<{ min: number | null }[]>(`SELECT avg(extract(epoch FROM visit_at - checked_in_at) / 60)::float8 AS min FROM appointments WHERE visit_at IS NOT NULL AND starts_at >= $1 AND starts_at < $2`, [from, now]);
    return { text: `${rows.length === 0 ? 'Nobody is waiting' : `${plural(rows.length, 'patient')} ${rows.length === 1 ? 'is' : 'are'} waiting`} right now.${avg.min === null ? '' : ` The average wait today is ${Math.round(avg.min)} minutes.`}`, rows: rows.slice(0, 6).map((r) => ({ label: r.name, value: `since ${clock(r.since, tz)}`, href: `/app/patients/${r.id}` })), sources: ['Check-ins, today'], link: { href: '/app/flow', label: 'Open patient flow' } };
  }

  private async doctors(): Promise<Answer> {
    const doctors = (await this.staff.list()).filter((s) => s.kind === 'DOCTOR');
    const here = doctors.filter((d) => d.state === 'here');
    const busy = doctors.filter((d) => d.state === 'busy');
    return { text: `${plural(here.length, 'doctor')} ${here.length === 1 ? 'is' : 'are'} free right now and ${busy.length} ${busy.length === 1 ? 'is' : 'are'} with a patient.`, rows: here.slice(0, 8).map((d) => ({ label: d.name, value: `${d.department}, ${d.location}` })), sources: ['Schedule, live'], link: { href: '/app/schedule', label: 'Open the schedule' } };
  }

  private async visits(tomorrow: boolean): Promise<Answer> {
    const { from, to } = await this.clock.today();
    const move = tomorrow ? DAY : 0;
    const rows = await this.db.query<{ status: string; n: number }[]>(`SELECT status, count(*)::int AS n FROM appointments WHERE starts_at >= $1 AND starts_at < $2 GROUP BY 1`, [new Date(from.getTime() + move), new Date(to.getTime() + move)]);
    const n = (...s: string[]) => rows.filter((r) => s.includes(r.status)).reduce((sum, r) => sum + r.n, 0);
    const booked = rows.reduce((s, r) => s + r.n, 0) - n('CANCELLED');
    if (tomorrow) return { text: `${plural(booked, 'visit')} ${booked === 1 ? 'is' : 'are'} booked for tomorrow. ${n('CONFIRMED')} ${n('CONFIRMED') === 1 ? 'is' : 'are'} confirmed.`, rows: [], sources: ['Schedule'], link: { href: '/app/schedule', label: 'Open the schedule' } };
    return { text: `${plural(booked, 'visit')} ${booked === 1 ? 'is' : 'are'} booked for today. ${n('DONE')} are finished, ${n('CHECKED_IN', 'IN_VISIT', 'DIAGNOSTICS', 'CHECKOUT')} are in the building and ${n('BOOKED', 'CONFIRMED')} are still to come.`, rows: [], sources: ['Schedule, live'], link: { href: '/app/schedule', label: 'Open the schedule' } };
  }
}
