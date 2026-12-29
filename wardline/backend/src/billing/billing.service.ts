import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, In } from 'typeorm';
import { AuditService, type Who } from '../common/audit.service.js';
import { ClockService } from '../common/clock.service.js';
import { like } from '../common/fields.js';
import { clash, missing, wrong } from '../common/problem.js';
import { APPEAL_DAYS, appealDraft, BUCKETS, canDeny, canMoveClaim, type DenialReason } from '../core/claims.js';
import { change, claimNo, mrn, percent, usd } from '../core/money.js';
import { DAY, dayName } from '../core/time.js';
import { AuditLog, Claim, type ClaimStatus, Payment } from '../entities/index.js';

const PAGE = 20;
export type ClaimFilter = 'action' | 'draft' | 'open' | 'denied' | 'paid' | 'all';
const SHOWS: Record<ClaimFilter, ClaimStatus[]> = { action: ['DRAFT', 'DENIED'], draft: ['DRAFT'], open: ['SUBMITTED', 'APPEALED'], denied: ['DENIED'], paid: ['PAID'], all: ['DRAFT', 'SUBMITTED', 'DENIED', 'APPEALED', 'PAID'] };

@Injectable()
export class BillingService {
  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
  ) {}

  async list(filter: { show: ClaimFilter; q: string; page: number }) {
    const query = this.db.getRepository(Claim).createQueryBuilder('c').innerJoinAndSelect('c.patient', 'p').where('c.status IN (:...statuses)', { statuses: SHOWS[filter.show] }).take(PAGE).skip(filter.page * PAGE);
    const digits = filter.q.replace(/^clm-?/i, '');
    if (filter.q) query.andWhere('(p.name ILIKE :q OR c.payer ILIKE :q OR c.number = :n)', { q: like(filter.q), n: /^\d{1,9}$/.test(digits) ? Number(digits) - 40_000 : -1 });
    // A denial that nobody can appeal any more is not something to do.
    if (filter.show === 'action') query.andWhere(`(c.status = 'DRAFT' OR c.appealBy > :now)`, { now: new Date() });
    // What runs out first is on top.
    if (filter.show === 'action' || filter.show === 'denied') query.orderBy('c.appealBy', 'ASC', 'NULLS LAST').addOrderBy('c.serviceAt', 'ASC');
    else query.orderBy('c.serviceAt', 'DESC');
    const [rows, total] = await query.addOrderBy('c.id').getManyAndCount();
    return {
      claims: rows.map((c) => ({ id: c.id, number: claimNo(c.number), patientId: c.patientId, patient: c.patient.name, mrn: mrn(c.patient.number), payer: c.payer, service: c.service, code: c.code, amountCents: c.amountCents, paidCents: c.paidCents, status: c.status, denialReason: c.denialReason, appealBy: c.appealBy, serviceAt: c.serviceAt, submittedAt: c.submittedAt })),
      total, page: filter.page, pages: Math.ceil(total / PAGE),
    };
  }

  async summary() {
    const { now } = await this.clock.today();
    const ago = (days: number) => new Date(now.getTime() - days * DAY);
    const [statuses, aging, [money], [denied]] = await Promise.all([
      this.db.query<{ status: ClaimStatus; n: number; late: number; cents: number }[]>(`SELECT status, count(*)::int AS n, count(*) FILTER (WHERE status = 'DENIED' AND appeal_by <= $1)::int AS late, sum(amount_cents - paid_cents)::float8 AS cents FROM claims GROUP BY status`, [now]),
      this.db.query<{ bucket: number; n: number; cents: number }[]>(
        `SELECT least(3, CASE WHEN d <= 30 THEN 0 WHEN d <= 60 THEN 1 WHEN d <= 90 THEN 2 ELSE 3 END) AS bucket, count(*)::int AS n, sum(open)::float8 AS cents
         FROM (SELECT floor(extract(epoch FROM $1::timestamptz - submitted_at) / 86400) AS d, amount_cents - paid_cents AS open FROM claims WHERE status IN ('SUBMITTED', 'DENIED', 'APPEALED')) x GROUP BY 1`,
        [now],
      ),
      this.db.query<{ now: number; before: number }[]>(`SELECT coalesce(sum(amount_cents) FILTER (WHERE paid_at > $1), 0)::float8 AS now, coalesce(sum(amount_cents) FILTER (WHERE paid_at <= $1), 0)::float8 AS before FROM payments WHERE paid_at > $2 AND paid_at <= $3`, [ago(30), ago(60), now]),
      this.db.query<{ denied: number; decided: number; days: number | null }[]>(
        `SELECT count(*) FILTER (WHERE denial_reason IS NOT NULL)::int AS denied, count(*)::int AS decided, avg(extract(epoch FROM decided_at - submitted_at) / 86400) FILTER (WHERE status = 'PAID')::float8 AS days FROM claims WHERE decided_at > $1`,
        [ago(90)],
      ),
    ]);
    const of = (s: ClaimStatus) => statuses.find((x) => x.status === s) ?? { n: 0, late: 0, cents: 0 };
    const group = (list: ClaimStatus[]) => list.reduce((sum, s) => sum + of(s).n, 0);
    return {
      collected: { cents: money.now, change: change(money.now, money.before) },
      open: { count: group(['SUBMITTED', 'DENIED', 'APPEALED']), cents: of('SUBMITTED').cents + of('DENIED').cents + of('APPEALED').cents },
      drafts: { count: of('DRAFT').n, cents: of('DRAFT').cents },
      denialRate: percent(denied.denied, denied.decided),
      daysToPay: denied.days === null ? null : Math.round(denied.days),
      aging: BUCKETS.map((label, i) => ({ label, count: aging.find((a) => a.bucket === i)?.n ?? 0, cents: aging.find((a) => a.bucket === i)?.cents ?? 0 })),
      counts: Object.fromEntries(Object.entries(SHOWS).map(([key, list]) => [key, group(list) - (key === 'action' ? of('DENIED').late : 0)])) as Record<ClaimFilter, number>,
    };
  }

  async one(id: string) {
    const m = this.db.manager;
    const c = await m.findOne(Claim, { where: { id }, relations: { patient: true, appointment: { doctor: true, department: true } } });
    if (!c) throw missing('claim');
    const { timezone: tz } = await this.clock.network();
    const [payments, log] = await Promise.all([m.find(Payment, { where: { claimId: id }, order: { paidAt: 'ASC' } }), m.find(AuditLog, { where: { target: id }, order: { at: 'DESC' }, take: 20 })]);
    return {
      claim: {
        id: c.id, number: claimNo(c.number), payer: c.payer, service: c.service, code: c.code, amountCents: c.amountCents, paidCents: c.paidCents, status: c.status, denialReason: c.denialReason, appealText: c.appealText, appealBy: c.appealBy, serviceAt: c.serviceAt, submittedAt: c.submittedAt, decidedAt: c.decidedAt,
        patientId: c.patientId, patient: c.patient.name, mrn: mrn(c.patient.number), doctor: c.appointment?.doctor.name ?? null, department: c.appointment?.department.name ?? null,
      },
      payments,
      log,
      draft: c.status === 'DENIED' && c.denialReason ? appealDraft({ reason: c.denialReason, service: c.service, number: claimNo(c.number), day: dayName(c.serviceAt, tz), amount: usd(c.amountCents) }) : null,
    };
  }

  private async lock(m: EntityManager, id: string, to: ClaimStatus) {
    const claim = await m.findOne(Claim, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!claim) throw missing('claim');
    if (!canMoveClaim(claim.status, to)) throw clash(`This claim is ${claim.status.toLowerCase()} now. Look at it again.`);
    return claim;
  }

  async submit(m: EntityManager, who: Who, ids: string[]) {
    const drafts = await m.find(Claim, { where: { id: In(ids), status: 'DRAFT' }, lock: { mode: 'pessimistic_write' } });
    if (drafts.length === 0) throw clash('These claims were submitted already.');
    await m.update(Claim, { id: In(drafts.map((d) => d.id)) }, { status: 'SUBMITTED', submittedAt: new Date(), auto: false });
    for (const d of drafts) await this.audit.log(m, who, 'claims', 'Submitted a claim', claimNo(d.number), d.id);
    return drafts.length;
  }

  async deny(who: Who, id: string, reason: DenialReason) {
    await this.db.transaction(async (m) => {
      const claim = await this.lock(m, id, 'DENIED');
      if (!canDeny(claim.payer)) throw clash('The patient pays this one alone, so there is no payer that could refuse it.');
      const now = new Date();
      await m.update(Claim, { id }, { status: 'DENIED', denialReason: reason, decidedAt: now, appealBy: new Date(now.getTime() + APPEAL_DAYS * DAY), auto: false });
      await this.audit.log(m, who, 'claims', 'Recorded a denial', `${claimNo(claim.number)}: ${reason}`, id);
    });
    return { ok: true };
  }

  async appeal(m: EntityManager, who: Who, id: string, text: string) {
    const claim = await this.lock(m, id, 'APPEALED');
    if (claim.appealBy && claim.appealBy < new Date()) throw clash('The time to appeal is over.');
    await m.update(Claim, { id }, { status: 'APPEALED', appealText: text, submittedAt: claim.submittedAt ?? new Date(), auto: false });
    await this.audit.log(m, who, 'claims', 'Appealed a denial', claimNo(claim.number), id);
  }

  async pay(who: Who, id: string, amountCents: number, method: string) {
    await this.db.transaction(async (m) => {
      const claim = await this.lock(m, id, 'PAID');
      const open = claim.amountCents - claim.paidCents;
      if (amountCents > open) throw wrong(`Only ${usd(open)} is still open.`, 'amountCents');
      const now = new Date();
      await m.insert(Payment, { claimId: id, amountCents, method, paidAt: now });
      const full = amountCents === open;
      await m.update(Claim, { id }, { paidCents: claim.paidCents + amountCents, auto: false, ...(full && { status: 'PAID', decidedAt: now, appealBy: null }) });
      await this.audit.log(m, who, 'claims', full ? 'Recorded the full payment' : 'Recorded a part payment', `${claimNo(claim.number)}, ${usd(amountCents)}`, id);
    });
    return { ok: true };
  }

  /** For the agents. */
  async openWork() {
    const m = this.db.manager;
    const [denied, drafts, history] = await Promise.all([
      m.find(Claim, { where: { status: 'DENIED' }, relations: { patient: true } }),
      m.find(Claim, { where: { status: 'DRAFT' }, relations: { appointment: { department: true } } }),
      m.query<{ reason: string; won: number; decided: number }[]>(`SELECT denial_reason AS reason, count(*) FILTER (WHERE status = 'PAID')::int AS won, count(*)::int AS decided FROM claims WHERE denial_reason IS NOT NULL AND appeal_text IS NOT NULL AND status IN ('PAID', 'DENIED') GROUP BY 1`),
    ]);
    return {
      denied: denied.filter((c) => c.appealBy && c.denialReason).map((c) => ({ id: c.id, number: c.number, patient: c.patient.name, payer: c.payer, service: c.service, amountCents: c.amountCents, reason: c.denialReason!, serviceAt: c.serviceAt, appealBy: c.appealBy! })),
      drafts: drafts.map((c) => ({ id: c.id, department: c.appointment?.department.name ?? 'Other', amountCents: c.amountCents, serviceAt: c.serviceAt })),
      history,
    };
  }
}
