import { Injectable } from '@nestjs/common';
import { Between, DataSource, type EntityManager, In, MoreThan, Not } from 'typeorm';
import { AuditService, type Who } from '../common/audit.service.js';
import { ClockService } from '../common/clock.service.js';
import { clash, missing, wrong } from '../common/problem.js';
import { mrn } from '../core/money.js';
import { hash } from '../core/random.js';
import { freeSlots, overlaps } from '../core/slots.js';
import { addDays, clock, DAY, dayName, dayOf, dayRange, HOUR, minuteOf, MINUTE, weekday } from '../core/time.js';
import { canMove, nextSteps, stamps, TAKES_TIME, visitKind } from '../core/visits.js';
import { Appointment, Claim, Department, Message, Patient, type Priority, Staff, type VisitStatus, WaitlistEntry } from '../entities/index.js';

export const roomOf = (doctorId: string) => `Room ${101 + (hash(doctorId) % 48)}`;

@Injectable()
export class ScheduleService {
  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
  ) {}

  async list(filter: { from: string; to: string; doctorId?: string; locationId?: string; departmentId?: string }) {
    const { timezone: tz } = await this.clock.network();
    if (filter.to < filter.from || filter.to > addDays(filter.from, 41)) throw wrong('Pick at most six weeks.');
    const { doctorId, locationId, departmentId } = filter;
    const rows = await this.db.getRepository(Appointment).find({
      where: { startsAt: Between(dayRange(filter.from, tz).from, new Date(dayRange(filter.to, tz).to.getTime() - 1)), ...(doctorId && { doctorId }), ...(locationId && { locationId }), ...(departmentId && { departmentId }) },
      relations: { patient: true, doctor: true, department: true, location: true },
      order: { startsAt: 'ASC', id: 'ASC' },
      take: 3000,
    });
    return rows.map((a) => ({
      id: a.id, day: dayOf(a.startsAt, tz), startMinute: minuteOf(a.startsAt, tz), startsAt: a.startsAt, minutes: a.minutes, kind: a.kind, room: a.room, status: a.status, next: nextSteps(a.status), reason: a.reason,
      patientId: a.patientId, patient: a.patient.name, mrn: mrn(a.patient.number), doctorId: a.doctorId, doctor: a.doctor.name, department: a.department.name, location: a.location.short,
      checkedInAt: a.checkedInAt, visitAt: a.visitAt, diagnosticsAt: a.diagnosticsAt, checkoutAt: a.checkoutAt, doneAt: a.doneAt, reminderSentAt: a.reminderSentAt,
    }));
  }

  async slots(doctorId: string, day: string, kind: string) {
    const { now, tz } = await this.clock.today();
    const doctor = await this.db.getRepository(Staff).findOneBy({ id: doctorId, kind: 'DOCTOR', active: true });
    if (!doctor) throw missing('doctor');
    const minutes = visitKind(kind)?.minutes ?? 20;
    const { from, to } = dayRange(day, tz);
    const busy = await this.db.getRepository(Appointment).find({ where: { doctorId, status: In(TAKES_TIME), startsAt: Between(new Date(from.getTime() - 4 * HOUR), to) }, select: { startsAt: true, minutes: true } });
    return { works: doctor.workDays.includes(weekday(day)), minutes, slots: freeSlots(day, doctor, busy, minutes, now, tz) };
  }

  /** Checks the time and holds the doctor's calendar until the transaction ends, so two people can't take the same slot. */
  private async hold(m: EntityManager, doctorId: string, startsAt: Date, minutes: number, except?: string) {
    const { now, tz } = await this.clock.today();
    const doctor = await m.findOneBy(Staff, { id: doctorId, kind: 'DOCTOR', active: true });
    if (!doctor) throw wrong('Pick a doctor.', 'doctorId');
    if (startsAt <= now) throw wrong('Pick a time that has not passed.', 'startsAt');
    const start = minuteOf(startsAt, tz);
    if (!doctor.workDays.includes(weekday(dayOf(startsAt, tz))) || start < doctor.startMinute || start + minutes > doctor.endMinute) throw wrong(`${doctor.name} has no clinic at that time.`, 'startsAt');
    await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [doctorId]);
    const near = await m.find(Appointment, { where: { doctorId, status: In(TAKES_TIME), startsAt: Between(new Date(startsAt.getTime() - 4 * HOUR), new Date(startsAt.getTime() + minutes * MINUTE)), ...(except && { id: Not(except) }) } });
    if (near.some((a) => overlaps(a, { startsAt, minutes }))) throw clash(`${doctor.name} already has a visit at that time.`, 'startsAt');
    return { doctor, tz };
  }

  async book(m: EntityManager, who: Who, input: { patientId: string; doctorId: string; kind: string; startsAt: Date; reason: string }) {
    const kind = visitKind(input.kind);
    if (!kind) throw wrong('Pick a kind of visit.', 'kind');
    const patient = await m.findOneBy(Patient, { id: input.patientId });
    if (!patient) throw wrong('Pick a patient.', 'patientId');
    const { doctor, tz } = await this.hold(m, input.doctorId, input.startsAt, kind.minutes);
    const own = await m.find(Appointment, { where: { patientId: patient.id, status: In(TAKES_TIME), startsAt: Between(new Date(input.startsAt.getTime() - 4 * HOUR), new Date(input.startsAt.getTime() + kind.minutes * MINUTE)) } });
    if (own.some((a) => overlaps(a, { startsAt: input.startsAt, minutes: kind.minutes }))) throw clash('This patient already has a visit at that time.', 'startsAt');
    const made = await m.save(m.create(Appointment, { ...input, minutes: kind.minutes, departmentId: doctor.departmentId, locationId: doctor.locationId, room: roomOf(doctor.id) }));
    await this.audit.log(m, who, 'schedule', 'Booked a visit', `${mrn(patient.number)}, ${doctor.name}, ${dayName(input.startsAt, tz)}, ${clock(input.startsAt, tz)}`, patient.id);
    return made;
  }

  private async lock(m: EntityManager, id: string) {
    const visit = await m.findOne(Appointment, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!visit) throw missing('visit');
    return visit;
  }

  async move(who: Who, id: string, input: { doctorId: string; startsAt: Date }) {
    await this.db.transaction(async (m) => {
      const visit = await this.lock(m, id);
      if (visit.status !== 'BOOKED' && visit.status !== 'CONFIRMED') throw clash('Only a visit that has not started can move.');
      const { doctor, tz } = await this.hold(m, input.doctorId, input.startsAt, visit.minutes, id);
      // A new time has to be confirmed again.
      await m.update(Appointment, { id }, { startsAt: input.startsAt, doctorId: doctor.id, departmentId: doctor.departmentId, locationId: doctor.locationId, room: roomOf(doctor.id), status: 'BOOKED', reminderSentAt: null, auto: false });
      await this.audit.log(m, who, 'schedule', 'Moved a visit', `${doctor.name}, ${dayName(input.startsAt, tz)}, ${clock(input.startsAt, tz)}`, visit.patientId);
    });
    return { ok: true };
  }

  async setStatus(who: Who, id: string, to: VisitStatus) {
    await this.db.transaction(async (m) => {
      const visit = await this.lock(m, id);
      if (visit.status === to) return;
      if (!canMove(visit.status, to)) throw clash('Someone moved this visit in the meantime. Look at it again.');
      const { now, tz } = await this.clock.today();
      const starting = to === 'CHECKED_IN' && visit.status !== 'IN_VISIT';
      if ((starting || to === 'NO_SHOW') && dayOf(visit.startsAt, tz) !== dayOf(now, tz)) throw clash('This visit is on another day.');
      if (to === 'NO_SHOW' && visit.startsAt > now) throw clash('The visit has not started yet.');
      if (to === 'BOOKED') await this.hold(m, visit.doctorId, visit.startsAt, visit.minutes, id);
      await m.update(Appointment, { id }, { status: to, auto: false, ...stamps(visit.status, to, now) });
      if (to === 'DONE') await this.charge(m, visit, now);
      await this.audit.log(m, who, 'flow', `Moved a visit to ${to.toLowerCase().replace('_', ' ')}`, visit.kind, visit.patientId);
    });
    return { ok: true };
  }

  /** A finished visit becomes a claim that billing can send. */
  private async charge(m: EntityManager, visit: Appointment, now: Date) {
    const kind = visitKind(visit.kind);
    if (!kind || (await m.existsBy(Claim, { appointmentId: visit.id }))) return;
    const patient = await m.findOneByOrFail(Patient, { id: visit.patientId });
    await m.insert(Claim, { patientId: visit.patientId, appointmentId: visit.id, payer: patient.payer, service: kind.name, code: kind.code, amountCents: kind.cents, serviceAt: now });
  }

  async remind(m: EntityManager, who: Who, ids: string[], body: string) {
    const { now, tz } = await this.clock.today();
    const visits = await m.find(Appointment, { where: { id: In(ids), status: 'BOOKED', startsAt: MoreThan(now) } });
    const open = visits.filter((v) => !v.reminderSentAt);
    if (open.length === 0) throw clash('Everyone has confirmed or was reminded already.');
    await m.insert(Message, open.map((v) => ({ patientId: v.patientId, body: `${body} (${dayName(v.startsAt, tz)}, ${clock(v.startsAt, tz)})` })));
    await m.update(Appointment, { id: In(open.map((v) => v.id)) }, { reminderSentAt: now });
    await this.audit.log(m, who, 'schedule', 'Wrote reminders', `${open.length} messages`);
    return open.length;
  }

  async waitlist() {
    const rows = await this.db.getRepository(WaitlistEntry).find({ where: { status: 'WAITING' }, relations: { patient: true, department: true, doctor: true }, order: { priority: 'DESC', createdAt: 'ASC' } });
    return rows.map((w) => ({ id: w.id, patientId: w.patientId, patient: w.patient.name, mrn: mrn(w.patient.number), departmentId: w.departmentId, department: w.department.name, doctorId: w.doctorId, doctor: w.doctor?.name ?? null, kind: w.kind, priority: w.priority, createdAt: w.createdAt }));
  }

  async addToWaitlist(who: Who, input: { patientId: string; departmentId: string; doctorId: string | null; kind: string; priority: Priority }) {
    return this.db.transaction(async (m) => {
      const patient = await m.findOneBy(Patient, { id: input.patientId });
      if (!patient) throw wrong('Pick a patient.', 'patientId');
      if (!(await m.existsBy(Department, { id: input.departmentId }))) throw wrong('Pick a department.', 'departmentId');
      if (input.doctorId && !(await m.existsBy(Staff, { id: input.doctorId, departmentId: input.departmentId, kind: 'DOCTOR' }))) throw wrong('This doctor works in another department.', 'doctorId');
      if (!visitKind(input.kind)) throw wrong('Pick a kind of visit.', 'kind');
      if (await m.existsBy(WaitlistEntry, { patientId: patient.id, departmentId: input.departmentId, status: 'WAITING' })) throw clash('This patient is already waiting for this department.', 'patientId');
      const made = await m.save(m.create(WaitlistEntry, input));
      await this.audit.log(m, who, 'schedule', 'Added to the waitlist', mrn(patient.number), patient.id);
      return { id: made.id };
    });
  }

  async removeFromWaitlist(who: Who, id: string) {
    await this.db.transaction(async (m) => {
      const entry = await m.findOneBy(WaitlistEntry, { id, status: 'WAITING' });
      if (!entry) throw missing('entry');
      await m.update(WaitlistEntry, { id }, { status: 'REMOVED' });
      await this.audit.log(m, who, 'schedule', 'Took off the waitlist', entry.kind, entry.patientId);
    });
    return { ok: true };
  }

  async bookFromWaitlist(m: EntityManager, who: Who, id: string, doctorId: string, startsAt: Date) {
    const entry = await m.findOne(WaitlistEntry, { where: { id, status: 'WAITING' }, lock: { mode: 'pessimistic_write' } });
    if (!entry) throw clash('This person is not on the waitlist any more.');
    const made = await this.book(m, who, { patientId: entry.patientId, doctorId, kind: entry.kind, startsAt, reason: 'From the waitlist' });
    await m.update(WaitlistEntry, { id }, { status: 'BOOKED' });
    const { timezone: tz } = await this.clock.network();
    await m.insert(Message, { patientId: entry.patientId, body: `We found a time for your visit: ${dayName(startsAt, tz)}, ${clock(startsAt, tz)}. Call us if it does not suit you.` });
    return made;
  }

  /** For the agents. */
  async openWork(days: number) {
    const { now, tz, tomorrow } = await this.clock.today();
    const m = this.db.manager;
    const next = dayRange(tomorrow, tz);
    const [waiting, doctors, busy, unconfirmed] = await Promise.all([
      this.waitlist(),
      m.findBy(Staff, { kind: 'DOCTOR', active: true }),
      m.find(Appointment, { where: { status: In(TAKES_TIME), startsAt: Between(new Date(now.getTime() - 4 * HOUR), new Date(now.getTime() + (days + 1) * DAY)) }, select: { doctorId: true, startsAt: true, minutes: true } }),
      m.find(Appointment, { where: { status: 'BOOKED', startsAt: Between(next.from, next.to) }, relations: { patient: true, department: true } }),
    ]);
    return { waiting, doctors: doctors.map((d) => ({ ...d, busy: busy.filter((b) => b.doctorId === d.id) })), unconfirmed: unconfirmed.filter((a) => !a.reminderSentAt) };
  }
}
