import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BillingService } from '../billing/billing.service.js';
import { ClockService } from '../common/clock.service.js';
import { like } from '../common/fields.js';
import { change, claimNo, mrn, percent, plural, usd } from '../core/money.js';
import { AGENT_AREA, can } from '../core/permissions.js';
import { clock, DAY, weekday } from '../core/time.js';
import { flagOf, labTest } from '../core/labs.js';
import { AGENT_KIND_LIST, LabOrder, Suggestion, User, type VisitStatus } from '../entities/index.js';
import { BedsService } from '../flow/beds.service.js';

type Flow = { booked: number; cancelled: number; missed: number; checkedIn: number; seen: number; diagnostics: number; done: number; waitMin: number | null; visitMin: number | null; diagnosticsMin: number | null; checkoutMin: number | null };

@Injectable()
export class OverviewService {
  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly beds: BedsService,
    private readonly billing: BillingService,
  ) {}

  async overview(user: User, locationId: string | null) {
    const { now, tz, day, from, to } = await this.clock.today();
    const ago = (days: number) => new Date(now.getTime() - days * DAY);
    const here = '($3::uuid IS NULL OR location_id = $3)';
    const [money, visits, doctors, missed, [flow], waits, beds, waiting] = await Promise.all([
      can(user.role, 'claims')
        ? this.db.query<{ today: number; before: number; open: number; cents: number }[]>(
            `SELECT (SELECT coalesce(sum(amount_cents), 0)::float8 FROM payments WHERE paid_at >= $1 AND paid_at <= $2) AS today, (SELECT coalesce(sum(amount_cents), 0)::float8 FROM payments WHERE paid_at >= $1 - interval '1 day' AND paid_at <= $2 - interval '1 day') AS before,
              count(*)::int AS open, coalesce(sum(amount_cents - paid_cents), 0)::float8 AS cents FROM claims WHERE status IN ('SUBMITTED', 'DENIED', 'APPEALED')`,
            [from, now],
          )
        : null,
      this.db.query<{ status: VisitStatus; n: number }[]>(`SELECT status, count(*)::int AS n FROM appointments WHERE starts_at >= $1 AND starts_at < $2 AND ${here} GROUP BY 1`, [from, to, locationId]),
      this.db.query<{ today: number; busy: number }[]>(
        `SELECT count(*)::int AS today, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM appointments a WHERE a.doctor_id = s.id AND a.status = 'IN_VISIT' AND a.starts_at >= $1 AND a.starts_at < $2))::int AS busy FROM staff s WHERE kind = 'DOCTOR' AND active AND $4 = ANY(work_days) AND ${here}`,
        [from, to, locationId, weekday(day)],
      ),
      this.db.query<{ missed: number; all: number; missedBefore: number; allBefore: number }[]>(
        `SELECT count(*) FILTER (WHERE status = 'NO_SHOW' AND starts_at > $4)::int AS missed, count(*) FILTER (WHERE starts_at > $4)::int AS "all", count(*) FILTER (WHERE status = 'NO_SHOW' AND starts_at <= $4)::int AS "missedBefore", count(*) FILTER (WHERE starts_at <= $4)::int AS "allBefore" FROM appointments WHERE starts_at > $1 AND starts_at < $2 AND status <> 'CANCELLED' AND ${here}`,
        [ago(60), now, locationId, ago(30)],
      ),
      this.db.query<Flow[]>(
        `SELECT count(*)::int AS booked, count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled, count(*) FILTER (WHERE status = 'NO_SHOW')::int AS missed, count(checked_in_at)::int AS "checkedIn", count(visit_at)::int AS seen, count(diagnostics_at)::int AS diagnostics, count(done_at)::int AS done,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM visit_at - checked_in_at) / 60) AS "waitMin",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM coalesce(diagnostics_at, checkout_at) - visit_at) / 60) AS "visitMin",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM checkout_at - diagnostics_at) / 60) AS "diagnosticsMin",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM done_at - checkout_at) / 60) AS "checkoutMin"
         FROM appointments WHERE starts_at > $1 AND starts_at < $2 AND ${here}`,
        [ago(30), from, locationId],
      ),
      this.db.query<{ hour: number; min: number; n: number }[]>(`SELECT extract(hour FROM checked_in_at AT TIME ZONE $4)::int AS hour, avg(extract(epoch FROM coalesce(visit_at, $5::timestamptz) - checked_in_at) / 60)::float8 AS min, count(*)::int AS n FROM appointments WHERE checked_in_at IS NOT NULL AND starts_at >= $1 AND starts_at < $2 AND ${here} GROUP BY 1 ORDER BY 1`, [from, to, locationId, tz, now]),
      can(user.role, 'flow') ? this.beds.map() : null,
      can(user.role, 'agents') ? this.db.getRepository(Suggestion).find({ where: { status: 'WAITING' }, order: { decideBy: { direction: 'ASC', nulls: 'LAST' }, createdAt: 'ASC' } }) : [],
    ]);
    const n = (...list: VisitStatus[]) => visits.filter((v) => list.includes(v.status)).reduce((s, v) => s + v.n, 0);
    const units = beds?.filter((u) => !locationId || u.locationId === locationId);
    const all = units?.flatMap((u) => u.beds);
    const patients = waits.reduce((s, w) => s + w.n, 0);
    const mine = waiting.filter((s) => can(user.role, AGENT_AREA[s.agent], 'edit'));
    const [next] = mine.length ? mine : waiting;
    return {
      at: now,
      money: money && { today: money[0].today, change: change(money[0].today, money[0].before), open: { count: money[0].open, cents: money[0].cents } },
      doctors: { today: doctors[0].today, busy: doctors[0].busy, free: doctors[0].today - doctors[0].busy },
      noShow: { rate: percent(missed[0].missed, missed[0].all), before: missed[0].allBefore ? percent(missed[0].missedBefore, missed[0].allBefore) : null },
      beds: all && units && { total: all.length, taken: all.filter((b) => b.status === 'OCCUPIED').length, free: all.filter((b) => b.status === 'AVAILABLE').length, cleaning: all.filter((b) => b.status === 'CLEANING').length, wards: units.map((u) => ({ id: u.id, name: u.name, total: u.beds.length, taken: u.beds.filter((b) => b.status === 'OCCUPIED').length })) },
      visits: { booked: visits.reduce((s, v) => s + v.n, 0), done: n('DONE'), waiting: n('CHECKED_IN'), inside: n('IN_VISIT', 'DIAGNOSTICS', 'CHECKOUT'), coming: n('BOOKED', 'CONFIRMED'), cancelled: n('CANCELLED'), missed: n('NO_SHOW') },
      flow,
      waits: { average: patients ? waits.reduce((s, w) => s + w.min * w.n, 0) / patients : null, hours: waits.map(({ hour, min }) => ({ hour, min: Math.round(min) })) },
      suggestion: next ? { id: next.id, agent: next.agent, title: next.title, summary: next.summary, decideBy: next.decideBy, mine: mine.includes(next) } : null,
      after: (mine.length ? mine : waiting).slice(1, 3).map((s) => ({ id: s.id, agent: s.agent, title: s.title })),
      suggestions: waiting.length,
    };
  }

  /** The day in a few sentences. Every sentence comes from a number, none is written by a model. */
  async brief(user: User) {
    const o = await this.overview(user, null);
    const { tz } = await this.clock.today();
    const lines: { title: string; text: string; tone: 'good' | 'warn' | 'plain'; href: string }[] = [];
    const wait = o.waits.average === null ? null : Math.round(o.waits.average);
    lines.push({ title: 'Visits', text: `${plural(o.visits.booked, 'visit')} booked. ${o.visits.done} finished, ${o.visits.waiting + o.visits.inside} in the building, ${o.visits.coming} to come.`, tone: 'plain', href: '/app/schedule' });
    if (wait !== null) lines.push({ title: 'Waiting time', text: `${wait} minutes on average today. The usual wait over 30 days is ${Math.round(o.flow.waitMin ?? 0)}.`, tone: o.flow.waitMin !== null && wait > o.flow.waitMin * 1.25 ? 'warn' : 'good', href: '/app/flow' });
    if (o.beds?.total) {
      const full = [...o.beds.wards].sort((a, b) => b.taken / Math.max(1, b.total) - a.taken / Math.max(1, a.total))[0];
      const share = percent(o.beds.taken, o.beds.total);
      lines.push({ title: 'Beds', text: `${share}% taken, ${o.beds.free} free. ${full.name} is the fullest with ${full.taken} of ${full.total}.`, tone: share >= 90 ? 'warn' : 'good', href: '/app/flow?tab=beds' });
    }
    if (o.money) {
      const s = await this.billing.summary();
      lines.push({ title: 'Money', text: `${usd(o.money.today)} collected today. ${usd(s.open.cents)} is unpaid, ${usd(s.aging[2].cents + s.aging[3].cents)} of it for more than 60 days.`, tone: s.aging[2].cents + s.aging[3].cents > s.open.cents * 0.3 ? 'warn' : 'good', href: '/app/billing' });
    }
    lines.push({ title: 'No-shows', text: `${o.noShow.rate}% over 30 days${o.noShow.before === null ? '' : `, ${o.noShow.before}% in the 30 days before`}.`, tone: o.noShow.before !== null && o.noShow.rate - o.noShow.before >= 1 ? 'warn' : 'good', href: '/app/schedule' });
    const watch = lines.filter((l) => l.tone === 'warn').map((l) => l.title.toLowerCase());
    const waiting = can(user.role, 'agents') ? await this.db.getRepository(Suggestion).find({ where: { status: 'WAITING' }, order: { decideBy: { direction: 'ASC', nulls: 'LAST' } }, take: 6 }) : [];
    return {
      at: o.at,
      headline: watch.length === 0 ? 'Everything is on track.' : `Keep an eye on ${watch.length === 1 ? watch[0] : `${watch.slice(0, -1).join(', ')} and ${watch.at(-1)}`}.`,
      lines,
      waiting: waiting.map((s) => ({ id: s.id, agent: s.agent, title: s.title, summary: s.summary, decideBy: s.decideBy, by: s.decideBy ? clock(s.decideBy, tz) : null })),
      total: o.suggestions,
    };
  }

  async reports(days: number) {
    const { now, tz, from } = await this.clock.today();
    const start = new Date(from.getTime() - (days - 1) * DAY);
    const range = [start, now];
    const byDay = `to_char(date_trunc('day', %s AT TIME ZONE $3), 'YYYY-MM-DD')`;
    const [collected, visits, departments, payers, denials, doctors, weekdays] = await Promise.all([
      this.db.query<{ day: string; cents: number }[]>(`SELECT ${byDay.replace('%s', 'paid_at')} AS day, sum(amount_cents)::float8 AS cents FROM payments WHERE paid_at >= $1 AND paid_at <= $2 GROUP BY 1 ORDER BY 1`, [...range, tz]),
      this.db.query<{ day: string; done: number; missed: number; cancelled: number }[]>(`SELECT ${byDay.replace('%s', 'starts_at')} AS day, count(*) FILTER (WHERE status = 'DONE')::int AS done, count(*) FILTER (WHERE status = 'NO_SHOW')::int AS missed, count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled FROM appointments WHERE starts_at >= $1 AND starts_at <= $2 GROUP BY 1 ORDER BY 1`, [...range, tz]),
      this.db.query<{ name: string; visits: number; missed: number; cents: number; wait: number | null }[]>(
        `SELECT d.name, count(*) FILTER (WHERE a.status = 'DONE')::int AS visits, round(100.0 * count(*) FILTER (WHERE a.status = 'NO_SHOW') / nullif(count(*) FILTER (WHERE a.status <> 'CANCELLED'), 0), 1)::float8 AS missed, coalesce(sum(c.paid_cents), 0)::float8 AS cents, avg(extract(epoch FROM a.visit_at - a.checked_in_at) / 60)::float8 AS wait
         FROM appointments a JOIN departments d ON d.id = a.department_id LEFT JOIN claims c ON c.appointment_id = a.id WHERE a.starts_at >= $1 AND a.starts_at <= $2 GROUP BY 1 ORDER BY 2 DESC`,
        range,
      ),
      this.db.query<{ name: string; cents: number }[]>(`SELECT c.payer AS name, sum(p.amount_cents)::float8 AS cents FROM payments p JOIN claims c ON c.id = p.claim_id WHERE p.paid_at >= $1 AND p.paid_at <= $2 GROUP BY 1 ORDER BY 2 DESC`, range),
      this.db.query<{ name: string; n: number; cents: number }[]>(`SELECT denial_reason AS name, count(*)::int AS n, sum(amount_cents)::float8 AS cents FROM claims WHERE denial_reason IS NOT NULL AND service_at >= $1 AND service_at <= $2 GROUP BY 1 ORDER BY 2 DESC`, range),
      this.db.query<{ id: string; name: string; department: string; visits: number; minutes: number; open: number }[]>(
        `SELECT s.id, s.name, d.name AS department, count(a.id)::int AS visits, coalesce(sum(a.minutes), 0)::int AS minutes, (s.end_minute - s.start_minute) * (SELECT count(*)::int FROM generate_series($1::timestamptz, $2::timestamptz, interval '1 day') g WHERE extract(dow FROM g AT TIME ZONE $3)::int = ANY(s.work_days)) AS open
         FROM staff s JOIN departments d ON d.id = s.department_id LEFT JOIN appointments a ON a.doctor_id = s.id AND a.status = 'DONE' AND a.starts_at >= $1 AND a.starts_at <= $2 WHERE s.kind = 'DOCTOR' AND s.active GROUP BY s.id, d.name ORDER BY 5 DESC LIMIT 8`,
        [...range, tz],
      ),
      this.db.query<{ dow: number; min: number }[]>(`SELECT extract(dow FROM checked_in_at AT TIME ZONE $3)::int AS dow, avg(extract(epoch FROM visit_at - checked_in_at) / 60)::float8 AS min FROM appointments WHERE visit_at IS NOT NULL AND starts_at >= $1 AND starts_at <= $2 GROUP BY 1 ORDER BY 1`, [...range, tz]),
    ]);
    return { days, collected, visits, departments, payers, denials, doctors: doctors.map(({ open, minutes, ...d }) => ({ ...d, used: percent(minutes, open) })), weekdays };
  }

  async search(user: User, q: string) {
    if (q.length < 2) return { patients: [], staff: [], claims: [] };
    const digits = Number(q.replace(/\D/g, '')) || -1;
    const [patients, staff, claims] = await Promise.all([
      can(user.role, 'patients') ? this.db.query<{ id: string; name: string; number: number }[]>(`SELECT id, name, number FROM patients WHERE name ILIKE $1 OR number = $2 ORDER BY name LIMIT 6`, [like(q), Math.min(digits - 700_000, 2_000_000_000)]) : [],
      can(user.role, 'staff') ? this.db.query<{ id: string; name: string; title: string }[]>(`SELECT id, name, title FROM staff WHERE active AND name ILIKE $1 ORDER BY name LIMIT 5`, [like(q)]) : [],
      can(user.role, 'claims') ? this.db.query<{ id: string; number: number; name: string }[]>(`SELECT c.id, c.number, p.name FROM claims c JOIN patients p ON p.id = c.patient_id WHERE c.number = $1 LIMIT 3`, [Math.min(digits - 40_000, 2_000_000_000)]) : [],
    ]);
    return { patients: patients.map((p) => ({ id: p.id, title: p.name, sub: mrn(p.number) })), staff: staff.map((s) => ({ id: s.id, title: s.name, sub: s.title })), claims: claims.map((c) => ({ id: c.id, title: claimNo(c.number), sub: c.name })) };
  }

  async bell(user: User) {
    const kinds = AGENT_KIND_LIST.filter((k) => can(user.role, 'agents') && can(user.role, AGENT_AREA[k], 'edit'));
    const [suggestions, labs] = await Promise.all([
      kinds.length ? this.db.getRepository(Suggestion).createQueryBuilder('s').where(`s.status = 'WAITING' AND s.agent IN (:...kinds)`, { kinds }).orderBy('s.createdAt', 'DESC').take(15).getMany() : [],
      can(user.role, 'clinical', 'edit') ? this.db.getRepository(LabOrder).find({ where: { status: 'RESULTED' }, relations: { patient: true }, order: { resultedAt: 'DESC' }, take: 40 }) : [],
    ]);
    const items = [
      ...suggestions.map((s) => ({ id: s.id, kind: 'suggestion' as const, agent: s.agent, title: s.title, text: s.summary, href: `/app/agents/${s.id}`, at: s.createdAt })),
      ...labs.filter((l) => l.value !== null && flagOf(labTest(l.test), l.value) !== 'normal').slice(0, 10).map((l) => ({ id: l.id, kind: 'lab' as const, agent: null, title: `${l.test} is ${flagOf(labTest(l.test), l.value!)}`, text: `${l.patient.name}. The result needs a signature.`, href: '/app/labs?show=sign', at: l.resultedAt! })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());
    return { items: items.map((i) => ({ ...i, new: i.at > user.bellSeenAt })), new: items.filter((i) => i.at > user.bellSeenAt).length };
  }

  async seen(user: User) {
    await this.db.getRepository(User).update({ id: user.id }, { bellSeenAt: new Date() });
    return { ok: true };
  }
}
