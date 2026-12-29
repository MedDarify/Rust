import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AuditService, type Who } from '../common/audit.service.js';
import { like } from '../common/fields.js';
import { clash, missing, wrong } from '../common/problem.js';
import { flagOf, LAB_NAMES, labTest, NEXT_LAB } from '../core/labs.js';
import { labNo, mrn } from '../core/money.js';
import { LabOrder, Patient, type Priority, Staff } from '../entities/index.js';

const PAGE = 20;
export type LabFilter = 'open' | 'sign' | 'all';

@Injectable()
export class LabsService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(filter: { show: LabFilter; q: string; page: number }) {
    const query = this.db.getRepository(LabOrder).createQueryBuilder('l').innerJoinAndSelect('l.patient', 'p').innerJoinAndSelect('l.orderedBy', 'd').addOrderBy('l.orderedAt', 'DESC').addOrderBy('l.id').take(PAGE).skip(filter.page * PAGE);
    if (filter.show === 'open') query.andWhere(`l.status IN ('ORDERED', 'COLLECTED', 'IN_LAB')`);
    if (filter.show === 'sign') query.andWhere(`l.status = 'RESULTED'`);
    if (filter.q) query.andWhere('(p.name ILIKE :q OR l.test ILIKE :q)', { q: like(filter.q) });
    const [[rows, total], counts] = await Promise.all([
      query.getManyAndCount(),
      this.db.query<{ open: number; sign: number; all: number; urgent: number; hours: number | null }[]>(
        `SELECT count(*) FILTER (WHERE status IN ('ORDERED', 'COLLECTED', 'IN_LAB'))::int AS open, count(*) FILTER (WHERE status = 'RESULTED')::int AS sign, count(*)::int AS "all",
          count(*) FILTER (WHERE status IN ('ORDERED', 'COLLECTED', 'IN_LAB') AND priority = 'URGENT')::int AS urgent,
          round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM resulted_at - ordered_at) / 3600) FILTER (WHERE resulted_at > now() - interval '7 days'))::numeric, 1)::float8 AS hours
         FROM lab_orders`,
      ),
    ]);
    return {
      orders: rows.map((l) => {
        const t = labTest(l.test);
        return { id: l.id, number: labNo(l.number), patientId: l.patientId, patient: l.patient.name, mrn: mrn(l.patient.number), test: l.test, sample: t.sample, unit: t.unit, low: t.low, high: t.high, priority: l.priority, status: l.status, value: l.value, flag: l.value === null ? null : flagOf(t, l.value), orderedBy: l.orderedBy.name, orderedAt: l.orderedAt, collectedAt: l.collectedAt, inLabAt: l.inLabAt, resultedAt: l.resultedAt, signedAt: l.signedAt, signedBy: l.signedBy, comment: l.comment };
      }),
      counts: counts[0], total, page: filter.page, pages: Math.ceil(total / PAGE),
    };
  }

  async order(who: Who, input: { patientId: string; doctorId: string; test: string; priority: Priority }) {
    return this.db.transaction(async (m) => {
      const patient = await m.findOneBy(Patient, { id: input.patientId });
      if (!patient) throw wrong('Pick a patient.', 'patientId');
      if (!(await m.existsBy(Staff, { id: input.doctorId, kind: 'DOCTOR' }))) throw wrong('Pick a doctor.', 'doctorId');
      if (!LAB_NAMES.includes(input.test as (typeof LAB_NAMES)[number])) throw wrong('Pick a test.', 'test');
      const made = await m.save(m.create(LabOrder, { patientId: patient.id, orderedById: input.doctorId, test: input.test, priority: input.priority, orderedAt: new Date() }));
      await this.audit.log(m, who, 'clinical', 'Ordered a lab test', `${input.test}, ${mrn(patient.number)}`, patient.id);
      return { id: made.id };
    });
  }

  private async lock(m: EntityManager, id: string) {
    const order = await m.findOne(LabOrder, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!order) throw missing('order');
    return order;
  }

  async advance(who: Who, id: string) {
    await this.db.transaction(async (m) => {
      const order = await this.lock(m, id);
      const next = NEXT_LAB[order.status];
      if (!next) throw clash('This order needs a result or a signature now.');
      await m.update(LabOrder, { id }, { status: next, auto: false, ...(next === 'COLLECTED' ? { collectedAt: new Date() } : { inLabAt: new Date() }) });
      await this.audit.log(m, who, 'clinical', next === 'COLLECTED' ? 'Collected a sample' : 'Sent a sample to the lab', labNo(order.number), order.patientId);
    });
    return { ok: true };
  }

  async result(who: Who, id: string, value: number) {
    return this.db.transaction(async (m) => {
      const order = await this.lock(m, id);
      if (order.status !== 'IN_LAB') throw clash('The sample is not in the lab.');
      await m.update(LabOrder, { id }, { status: 'RESULTED', value, resultedAt: new Date(), auto: false });
      await this.audit.log(m, who, 'clinical', 'Entered a lab result', labNo(order.number), order.patientId);
      return { flag: flagOf(labTest(order.test), value) };
    });
  }

  async sign(who: Who, id: string, comment: string) {
    await this.db.transaction(async (m) => {
      const order = await this.lock(m, id);
      if (order.status !== 'RESULTED') throw clash('There is no open result to sign.');
      if (flagOf(labTest(order.test), order.value ?? 0) !== 'normal' && !comment) throw wrong('The value is outside the range. Write what happens next.', 'comment');
      await m.update(LabOrder, { id }, { status: 'SIGNED', signedAt: new Date(), signedBy: who.name, comment, auto: false });
      await this.audit.log(m, who, 'clinical', 'Signed a lab result', labNo(order.number), order.patientId);
    });
    return { ok: true };
  }
}
