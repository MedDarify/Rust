import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import { AuditService, type Who } from '../common/audit.service.js';
import { clash, missing, wrong } from '../common/problem.js';
import { mrn } from '../core/money.js';
import { DAY, MINUTE } from '../core/time.js';
import { Admission, Bed, type BedStatus, type DischargeStep, Patient, Unit } from '../entities/index.js';

/** How long cleaning a bed usually takes. */
const CLEANING = 45 * MINUTE;

@Injectable()
export class BedsService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async map() {
    const m = this.db.manager;
    const [units, beds, stays] = await Promise.all([
      m.find(Unit, { relations: { location: true, department: true }, order: { name: 'ASC' } }),
      m.find(Bed, { order: { label: 'ASC' } }),
      m.find(Admission, { where: { dischargedAt: IsNull() }, relations: { patient: true } }),
    ]);
    const stay = new Map(stays.map((s) => [s.bedId, s]));
    return units.map((u) => ({
      id: u.id, name: u.name, code: u.code, department: u.department.name, locationId: u.locationId, location: u.location.name,
      beds: beds.filter((b) => b.unitId === u.id).map((b) => {
        const s = stay.get(b.id);
        return { id: b.id, label: b.label, status: b.status, readyAt: b.readyAt, cleanFirst: b.cleanFirst, changedAt: b.changedAt, stay: s ? { id: s.id, patientId: s.patientId, patient: s.patient.name, mrn: mrn(s.patient.number), reason: s.reason, admittedAt: s.admittedAt, expectedOutAt: s.expectedOutAt, step: s.step } : null };
      }),
    }));
  }

  private async lock(m: EntityManager, id: string) {
    const bed = await m.findOne(Bed, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!bed) throw missing('bed');
    return bed;
  }

  async admit(who: Who, bedId: string, input: { patientId: string; reason: string; days: number }) {
    await this.db.transaction(async (m) => {
      const bed = await this.lock(m, bedId);
      if (bed.status !== 'AVAILABLE' && bed.status !== 'RESERVED') throw clash(`Bed ${bed.label} is not free any more.`);
      const patient = await m.findOneBy(Patient, { id: input.patientId });
      if (!patient) throw wrong('Pick a patient.', 'patientId');
      if (await m.existsBy(Admission, { patientId: patient.id, dischargedAt: IsNull() })) throw clash('This patient already has a bed.', 'patientId');
      const now = new Date();
      await m.insert(Admission, { patientId: patient.id, bedId, reason: input.reason, admittedAt: now, expectedOutAt: new Date(now.getTime() + input.days * DAY) });
      await m.update(Bed, { id: bedId }, { status: 'OCCUPIED', changedAt: now, readyAt: null, cleanFirst: false, auto: false });
      await this.audit.log(m, who, 'flow', 'Assigned a bed', `${mrn(patient.number)} to ${bed.label}`, patient.id);
    });
    return { ok: true };
  }

  async plan(who: Who, stayId: string, change: { step?: DischargeStep; days?: number }) {
    await this.db.transaction(async (m) => {
      const stay = await m.findOneBy(Admission, { id: stayId, dischargedAt: IsNull() });
      if (!stay) throw missing('stay');
      await m.update(Admission, { id: stayId }, { ...(change.step && { step: change.step }), ...(change.days !== undefined && { expectedOutAt: new Date(Date.now() + change.days * DAY) }), auto: false });
      await this.audit.log(m, who, 'flow', 'Changed a discharge plan', change.step?.toLowerCase().replace('_', ' ') ?? '', stay.patientId);
    });
    return { ok: true };
  }

  /** The patient leaves and the bed goes to cleaning. */
  async discharge(who: Who, stayId: string) {
    await this.db.transaction(async (m) => {
      const stay = await m.findOne(Admission, { where: { id: stayId, dischargedAt: IsNull() }, lock: { mode: 'pessimistic_write' } });
      if (!stay) throw missing('stay');
      if (stay.step !== 'READY') throw clash('The discharge is not ready yet. Finish the open steps first.');
      const now = new Date();
      await m.update(Admission, { id: stayId }, { dischargedAt: now, auto: false });
      await m.update(Bed, { id: stay.bedId }, { status: 'CLEANING', changedAt: now, readyAt: new Date(now.getTime() + CLEANING), cleanFirst: false, auto: false });
      await this.audit.log(m, who, 'flow', 'Discharged a patient', '', stay.patientId);
    });
    return { ok: true };
  }

  async setStatus(who: Who, id: string, status: BedStatus) {
    await this.db.transaction(async (m) => {
      const bed = await this.lock(m, id);
      if (bed.status === 'OCCUPIED') throw clash(`There is a patient in bed ${bed.label}.`);
      const now = new Date();
      await m.update(Bed, { id }, { status, changedAt: now, readyAt: status === 'CLEANING' ? new Date(now.getTime() + CLEANING) : null, cleanFirst: false, auto: false });
      await this.audit.log(m, who, 'flow', `Set a bed to ${status.toLowerCase()}`, bed.label, id);
    });
    return { ok: true };
  }

  async cleanFirst(m: EntityManager, who: Who, id: string) {
    const bed = await this.lock(m, id);
    if (bed.status !== 'CLEANING') throw clash(`Bed ${bed.label} is not in cleaning any more.`);
    await m.update(Bed, { id }, { cleanFirst: true });
    await this.audit.log(m, who, 'flow', 'Put a bed first for cleaning', bed.label, id);
  }

  /** For the agents. */
  async wards() {
    return (await this.map()).map((u) => ({
      id: u.id, name: u.name, total: u.beds.length, taken: u.beds.filter((b) => b.status === 'OCCUPIED').length, free: u.beds.filter((b) => b.status === 'AVAILABLE').length,
      cleaning: u.beds.filter((b) => b.status === 'CLEANING').map((b) => ({ id: b.id, label: b.label, since: b.changedAt, first: b.cleanFirst })),
    }));
  }
}
