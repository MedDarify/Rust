import { Injectable } from '@nestjs/common';
import { Between, DataSource, type EntityManager, LessThan, MoreThan } from 'typeorm';
import { AuditService, type Who } from '../common/audit.service.js';
import { ClockService } from '../common/clock.service.js';
import { clash, missing, wrong } from '../common/problem.js';
import { AGENTS, canWork, hoursInWeek, nursesNeeded, type Slot } from '../core/agents.js';
import { addDays, at, clock, DAY, dayName, minuteOf, weekday } from '../core/time.js';
import { Agent, Appointment, Department, Location, Shift, Staff, type StaffKind, Unit } from '../entities/index.js';

export const SHIFTS = { DAY: [7 * 60, 19 * 60], NIGHT: [19 * 60, 31 * 60] } as const;
export type ShiftName = keyof typeof SHIFTS;
/** Start and end of a shift. A night ends on the next morning. */
export const shiftTimes = (day: string, name: ShiftName, tz: string) => {
  const [from, to] = SHIFTS[name];
  return { startsAt: at(day, from, tz), endsAt: to > 1440 ? at(addDays(day, 1), to - 1440, tz) : at(day, to, tz) };
};

type Input = { name: string; kind: StaffKind; title: string; departmentId: string; locationId: string; unitId: string | null; workDays: number[]; startMinute: number; endMinute: number; maxHours: number };

@Injectable()
export class StaffService {
  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const { now, tz, day, from, to } = await this.clock.today();
    const m = this.db.manager;
    const [people, shifts, visits] = await Promise.all([
      m.find(Staff, { where: { active: true }, relations: { department: true, location: true, unit: true }, order: { name: 'ASC' } }),
      m.find(Shift, { where: { startsAt: Between(new Date(now.getTime() - 8 * DAY), new Date(now.getTime() + 8 * DAY)) }, order: { startsAt: 'ASC' } }),
      m.query<{ doctorId: string; n: number; done: number; busy: boolean }[]>(
        `SELECT doctor_id AS "doctorId", count(*)::int AS n, count(*) FILTER (WHERE status = 'DONE')::int AS done, bool_or(status = 'IN_VISIT') AS busy FROM appointments WHERE starts_at >= $1 AND starts_at < $2 AND status NOT IN ('CANCELLED', 'NO_SHOW') GROUP BY 1`,
        [from, to],
      ),
    ]);
    const minute = minuteOf(now, tz);
    return people.map((p) => {
      const own = shifts.filter((s) => s.staffId === p.id);
      const today = visits.find((v) => v.doctorId === p.id);
      const clinic = p.workDays.includes(weekday(day)) && minute >= p.startMinute && minute < p.endMinute;
      const shift = own.find((s) => s.startsAt <= now && s.endsAt > now);
      const state = p.kind === 'NURSE' ? (shift ? 'here' : 'off') : today?.busy ? 'busy' : clinic ? 'here' : 'off';
      return {
        id: p.id, name: p.name, kind: p.kind, title: p.title, departmentId: p.departmentId, department: p.department.name, locationId: p.locationId, location: p.location.short, unitId: p.unitId, unit: p.unit?.name ?? null,
        workDays: p.workDays, startMinute: p.startMinute, endMinute: p.endMinute, maxHours: p.maxHours, state,
        weekHours: p.kind === 'NURSE' ? hoursInWeek(own, now) : null,
        visitsToday: p.kind === 'DOCTOR' ? { all: today?.n ?? 0, done: today?.done ?? 0 } : null,
        nextShift: own.find((s) => s.startsAt > now)?.startsAt ?? null,
      };
    });
  }

  private async check(input: Partial<Input>) {
    const m = this.db.manager;
    if (input.departmentId && !(await m.existsBy(Department, { id: input.departmentId }))) throw wrong('Pick a department.', 'departmentId');
    if (input.locationId && !(await m.existsBy(Location, { id: input.locationId }))) throw wrong('Pick a location.', 'locationId');
    if (input.unitId && !(await m.existsBy(Unit, { id: input.unitId }))) throw wrong('Pick a ward.', 'unitId');
    if (input.kind === 'NURSE' && !input.unitId) throw wrong('Pick the ward this nurse belongs to.', 'unitId');
    if (input.kind === 'DOCTOR' && !input.workDays?.length) throw wrong('Pick at least one clinic day.', 'workDays');
    if (input.startMinute !== undefined && input.endMinute !== undefined && input.endMinute <= input.startMinute) throw wrong('The end has to be after the start.', 'endMinute');
  }

  async add(who: Who, input: Input) {
    await this.check(input);
    return this.db.transaction(async (m) => {
      const made = await m.save(m.create(Staff, { ...input, hourlyCents: input.kind === 'NURSE' ? 4_200 : 0 }));
      await this.audit.log(m, who, 'staff', 'Added a person', `${input.name}, ${input.title}`, made.id);
      return { id: made.id };
    });
  }

  async update(who: Who, id: string, change: { active?: boolean; workDays?: number[]; startMinute?: number; endMinute?: number; maxHours?: number }) {
    await this.db.transaction(async (m) => {
      const person = await m.findOneBy(Staff, { id });
      if (!person) throw missing('person');
      const next = { ...person, ...change };
      if (next.endMinute <= next.startMinute) throw wrong('The end has to be after the start.', 'endMinute');
      if (person.kind === 'DOCTOR' && next.workDays.length === 0) throw wrong('Pick at least one clinic day.', 'workDays');
      if (change.active === false && person.kind === 'DOCTOR') {
        const open = await m.countBy(Appointment, { doctorId: id, startsAt: MoreThan(new Date()), status: 'BOOKED' }) + (await m.countBy(Appointment, { doctorId: id, startsAt: MoreThan(new Date()), status: 'CONFIRMED' }));
        if (open > 0) throw clash(`${person.name} still has ${open} booked visits. Move or cancel them first.`);
      }
      await m.update(Staff, { id }, change);
      if (change.active === false) await m.delete(Shift, { staffId: id, startsAt: MoreThan(new Date()) });
      await this.audit.log(m, who, 'staff', change.active === false ? 'Removed a person' : 'Changed a person', person.name, id);
    });
    return { ok: true };
  }

  /** Seven days of shifts for every ward, with how many nurses each one needs. */
  async week(from: string) {
    const { timezone: tz } = await this.clock.network();
    const first = shiftTimes(from, 'DAY', tz).startsAt;
    const last = shiftTimes(addDays(from, 6), 'NIGHT', tz).startsAt;
    const [wards, shifts] = await Promise.all([this.wards(), this.db.getRepository(Shift).find({ where: { startsAt: Between(first, last) }, relations: { staff: true }, order: { startsAt: 'ASC' } })]);
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    return {
      days,
      wards: wards.map((w) => ({
        id: w.id, name: w.name, patients: w.patients, ratio: w.ratio, need: nursesNeeded(w.patients, w.ratio),
        slots: days.flatMap((day) => (Object.keys(SHIFTS) as ShiftName[]).map((name) => {
          const { startsAt, endsAt } = shiftTimes(day, name, tz);
          return { day, name, startsAt, endsAt, nurses: shifts.filter((s) => s.unitId === w.id && s.startsAt.getTime() === startsAt.getTime()).map((s) => ({ shiftId: s.id, id: s.staffId, name: s.staff.name })) };
        })),
      })),
    };
  }

  private wards() {
    return this.db.query<{ id: string; name: string; ratio: number; patients: number }[]>(
      `SELECT u.id, u.name, u.nurse_ratio AS ratio, count(b.id) FILTER (WHERE b.status = 'OCCUPIED')::int AS patients FROM units u LEFT JOIN beds b ON b.unit_id = u.id GROUP BY u.id ORDER BY u.name`,
    );
  }

  /** Nurses who can take a shift, best first. */
  async free(day: string, name: ShiftName, unitId: string) {
    const { timezone: tz } = await this.clock.network();
    const slot = shiftTimes(day, name, tz);
    const [nurses, limit] = await Promise.all([this.nurses(slot.startsAt), this.limit(this.db.manager)]);
    return nurses.filter((n) => canWork(n, slot, limit) === 'ok').map((n) => ({ id: n.id, name: n.name, own: n.unitId === unitId, hours: hoursInWeek(n.shifts, slot.endsAt) + 12 })).sort((a, b) => Number(b.own) - Number(a.own) || a.hours - b.hours).slice(0, 30);
  }

  private async nurses(around: Date) {
    const m = this.db.manager;
    const [people, shifts] = await Promise.all([m.findBy(Staff, { kind: 'NURSE', active: true }), m.findBy(Shift, { startsAt: Between(new Date(around.getTime() - 9 * DAY), new Date(around.getTime() + 9 * DAY)) })]);
    return people.map((p) => ({ id: p.id, name: p.name, unitId: p.unitId, hourlyCents: p.hourlyCents, maxHours: p.maxHours, shifts: shifts.filter((s) => s.staffId === p.id) }));
  }
  private async limit(m: EntityManager) {
    return (await m.findOneBy(Agent, { kind: 'WORKFORCE' }))?.limit ?? AGENTS.WORKFORCE.limit.start;
  }

  async addShift(m: EntityManager, who: Who, input: { staffId: string; unitId: string; startsAt: Date; endsAt: Date }) {
    const nurse = await m.findOneBy(Staff, { id: input.staffId, kind: 'NURSE', active: true });
    if (!nurse) throw wrong('Pick a nurse.', 'staffId');
    const unit = await m.findOneBy(Unit, { id: input.unitId });
    if (!unit) throw wrong('Pick a ward.', 'unitId');
    if (input.endsAt <= new Date()) throw clash('This shift is already over.');
    await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [nurse.id]);
    const shifts = await m.findBy(Shift, { staffId: nurse.id, startsAt: Between(new Date(input.startsAt.getTime() - 9 * DAY), new Date(input.startsAt.getTime() + 2 * DAY)) });
    const limit = await this.limit(m);
    const verdict = canWork({ shifts, maxHours: nurse.maxHours }, input, limit);
    if (verdict === 'rest') throw clash(`${nurse.name} needs ten hours of rest between shifts.`, 'staffId');
    if (verdict === 'hours') throw clash(`${nurse.name} would work more than ${Math.min(limit, nurse.maxHours)} hours in a week.`, 'staffId');
    const { timezone: tz } = await this.clock.network();
    await m.insert(Shift, input);
    await this.audit.log(m, who, 'staff', 'Added a shift', `${nurse.name}, ${unit.name}, ${dayName(input.startsAt, tz)}, ${clock(input.startsAt, tz)}`, nurse.id);
  }

  async planShift(who: Who, input: { staffId: string; unitId: string; day: string; name: ShiftName }) {
    const { timezone: tz } = await this.clock.network();
    await this.db.transaction((m) => this.addShift(m, who, { staffId: input.staffId, unitId: input.unitId, ...shiftTimes(input.day, input.name, tz) }));
    return { ok: true };
  }

  async removeShift(who: Who, id: string) {
    await this.db.transaction(async (m) => {
      const shift = await m.findOne(Shift, { where: { id }, relations: { staff: true, unit: true } });
      if (!shift) throw missing('shift');
      if (shift.startsAt <= new Date()) throw clash('This shift has already started.');
      await m.delete(Shift, { id });
      await this.audit.log(m, who, 'staff', 'Removed a shift', `${shift.staff.name}, ${shift.unit.name}`, shift.staffId);
    });
    return { ok: true };
  }

  /** For the agents: the shifts of the next days with their nurses. */
  async openWork(days = 3) {
    const { now, tz, day } = await this.clock.today();
    const [wards, nurses] = await Promise.all([this.wards(), this.nurses(now)]);
    const planned = await this.db.getRepository(Shift).findBy({ startsAt: Between(now, new Date(now.getTime() + (days + 1) * DAY)), endsAt: LessThan(new Date(now.getTime() + (days + 2) * DAY)) });
    const slots: Slot[] = [];
    for (let d = 0; d < days; d++)
      for (const name of Object.keys(SHIFTS) as ShiftName[]) {
        const times = shiftTimes(addDays(day, d), name, tz);
        if (times.startsAt <= now) continue;
        for (const w of wards) slots.push({ unitId: w.id, ...times, label: name, scheduled: planned.filter((s) => s.unitId === w.id && s.startsAt.getTime() === times.startsAt.getTime()).length });
      }
    return { wards, nurses, slots };
  }
}
