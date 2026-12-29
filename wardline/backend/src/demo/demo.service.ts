import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Between, DataSource, type EntityManager, In, IsNull, LessThan, type ObjectLiteral, type EntityTarget, Not } from 'typeorm';
import { ClockService } from '../common/clock.service.js';
import { AGENT_KINDS, AGENTS, canWork, nursesNeeded } from '../core/agents.js';
import { appealDraft, PAYERS } from '../core/claims.js';
import { LAB_TESTS, labTest } from '../core/labs.js';
import { claimNo, usd } from '../core/money.js';
import { random, type Random } from '../core/random.js';
import { hashPassword } from '../core/secrets.js';
import { overlaps } from '../core/slots.js';
import { addDays, at, DAY, dayName, dayOf, HOUR, MINUTE, weekday } from '../core/time.js';
import { VISIT_KINDS, visitKind } from '../core/visits.js';
import { Admission, Agent, type AgentKind, Appointment, AuditLog, Bed, Claim, Department, LabOrder, Location, Medication, Network, Note, Patient, Payment, Shift, Staff, Suggestion, Unit, User, Vital, WaitlistEntry } from '../entities/index.js';
import { roomOf } from '../schedule/schedule.service.js';
import { shiftTimes } from '../staff/staff.service.js';
import * as names from './names.js';
import { PEOPLE } from './people.js';
import { claimStory, labStory, visitStory } from './story.js';

const PAST = 100;
const AHEAD = 10;
const PATIENTS = 1400;

/** Fills an empty database with a sample hospital and keeps it alive while people try the app. */
@Injectable()
export class DemoService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Demo');
  private timer: NodeJS.Timeout | undefined;
  private busy = false;

  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
  ) {}

  async onApplicationBootstrap() {
    const password = process.env.DEMO_PASSWORD;
    if (!(await this.clock.find()) && password) {
      if (password.length < 8) throw new Error('DEMO_PASSWORD needs at least 8 characters.');
      await this.create(password, process.env.NETWORK_TIMEZONE || 'UTC');
      this.clock.forget();
      this.logger.log('Created the sample hospital');
    }
    if (!(await this.clock.find())?.demo) return;
    await this.tick();
    this.timer = setInterval(() => void this.tick(), MINUTE);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  private async fill<T extends ObjectLiteral>(m: EntityManager, target: EntityTarget<T>, rows: object[]) {
    for (let i = 0; i < rows.length; i += 500) await m.createQueryBuilder().insert().into(target).values(rows.slice(i, i + 500)).updateEntity(false).execute();
  }

  private async create(password: string, tz: string) {
    const passwordHash = await hashPassword(password);
    const now = new Date();
    const today = dayOf(now, tz);
    await this.db.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(1)');
      if (await m.existsBy(Network, { id: 1 })) return;
      const r = random('wardline');
      await m.insert(Network, { id: 1, name: 'Alder Health', timezone: tz, demo: true });
      await m.insert(User, PEOPLE.map(([name, email, role]) => ({ name, email, role, passwordHash })));
      await m.insert(Agent, AGENT_KINDS.map((kind) => ({ kind, limit: AGENTS[kind].limit.start })));

      const locations = [{ id: randomUUID(), name: 'Alder Medical Center', short: 'Alder', kind: 'HOSPITAL' as const }, { id: randomUUID(), name: 'Birch Street Clinic', short: 'Birch', kind: 'CLINIC' as const }, { id: randomUUID(), name: 'Cedar Clinic', short: 'Cedar', kind: 'CLINIC' as const }];
      await m.insert(Location, locations);
      const departments = names.DEPARTMENTS.map((name) => ({ id: randomUUID(), name }));
      await m.insert(Department, departments);
      const units = names.WARDS.map(([name, code, department, beds, nurseRatio]) => ({ id: randomUUID(), name, code, locationId: locations[0].id, departmentId: departments.find((d) => d.name === department)!.id, nurseRatio, beds }));
      await m.insert(Unit, units.map(({ id, name, code, locationId, departmentId, nurseRatio }) => ({ id, name, code, locationId, departmentId, nurseRatio })));

      const used = new Set<string>();
      const name = (rnd: Random, sex: 'FEMALE' | 'MALE') => {
        for (;;) {
          const full = `${rnd.pick(sex === 'FEMALE' ? names.FIRST_F : names.FIRST_M)} ${rnd.pick(names.LAST)}`;
          if (!used.has(full)) {
            used.add(full);
            return full;
          }
        }
      };
      const sexOf = (rnd: Random) => (rnd.chance(0.5) ? 'FEMALE' : 'MALE') as 'FEMALE' | 'MALE';
      const staff: Partial<Staff>[] = [];
      departments.forEach((d, i) => {
        for (let k = 0; k < 4; k++) {
          // Two days off each, spread over the week, so every day has a clinic.
          const off = [(i + k * 2) % 7, (i + k * 2 + 1) % 7];
          staff.push({ id: randomUUID(), name: `Dr ${name(r, sexOf(r))}`, kind: 'DOCTOR', title: names.TITLES[d.name], departmentId: d.id, locationId: locations[k % 3].id, unitId: null, workDays: [0, 1, 2, 3, 4, 5, 6].filter((x) => !off.includes(x)), startMinute: k % 2 ? 9 * 60 : 8 * 60, endMinute: k % 2 ? 20 * 60 : 18 * 60, maxHours: 48 });
        }
      });
      for (const u of units) {
        const count = nursesNeeded(Math.round(u.beds * 0.85), u.nurseRatio) * 5;
        for (let k = 0; k < count; k++) staff.push({ id: randomUUID(), name: name(r, sexOf(r)), kind: 'NURSE', title: k === 0 ? 'Charge nurse' : 'Registered nurse', departmentId: u.departmentId, locationId: u.locationId, unitId: u.id, workDays: [], hourlyCents: r.int(36, 52) * 100, maxHours: 48 });
      }
      locations.forEach((l, i) => {
        staff.push({ id: randomUUID(), name: name(r, sexOf(r)), kind: 'FRONT_DESK', title: 'Front desk', departmentId: departments[4].id, locationId: l.id, unitId: null, workDays: [1, 2, 3, 4, 5], maxHours: 40 });
        staff.push({ id: randomUUID(), name: name(r, sexOf(r)), kind: 'TECHNICIAN', title: i === 0 ? 'Lab technician' : 'Imaging technician', departmentId: departments[4].id, locationId: l.id, unitId: null, workDays: [1, 2, 3, 4, 5], maxHours: 40 });
      });
      await this.fill(m, Staff, staff);
      const doctors = staff.filter((s) => s.kind === 'DOCTOR') as Staff[];

      const patients = Array.from({ length: PATIENTS }, () => {
        const sex = sexOf(r);
        const full = name(r, sex);
        const born = new Date(now.getTime() - r.int(2, 88) * 365.25 * DAY - r.int(0, 364) * DAY).toISOString().slice(0, 10);
        return { id: randomUUID(), name: full, sex, birthDate: born, phone: `+1 555 01${String(r.int(0, 99)).padStart(2, '0')} ${String(r.int(1000, 9999))}`, email: `${full.toLowerCase().replace(' ', '.')}@example.com`, address: `${r.int(1, 240)} ${r.pick(names.STREETS)}`, language: r.pick(names.LANGUAGES), payer: r.pick(PAYERS), memberId: `M${r.int(1_000_000, 9_999_999)}`, allergies: r.chance(0.25) ? [r.pick(names.ALLERGIES)] : [], doctorId: r.pick(doctors).id, createdAt: new Date(now.getTime() - r.int(1, 900) * DAY) };
      });
      await this.fill(m, Patient, patients);

      const meds = patients.flatMap((p) => r.shuffle(names.MEDICATIONS).slice(0, r.int(0, 3)).filter(([n]) => !(n === 'Ibuprofen' && p.allergies.includes('Aspirin'))).map(([n, dose, schedule]) => {
        const startedAt = new Date(now.getTime() - r.int(20, 700) * DAY);
        return { patientId: p.id, name: n, dose, schedule, startedAt, stoppedAt: r.chance(0.2) ? new Date(startedAt.getTime() + 15 * DAY) : null, addedBy: r.pick(doctors).name };
      }));
      await this.fill(m, Medication, meds);

      // The past, all at once.
      const visits: Partial<Appointment>[] = [];
      for (let d = -PAST; d <= AHEAD; d++) visits.push(...this.plan(addDays(today, d), tz, doctors, patients, now));
      await this.fill(m, Appointment, visits);
      await this.finish(m, visits as Appointment[], patients, doctors, now, tz);

      const beds = units.flatMap((u) => Array.from({ length: u.beds }, (_, i) => ({ id: randomUUID(), unitId: u.id, label: `${u.code}-${String(i + 1).padStart(2, '0')}` })));
      const sick = r.shuffle(patients);
      const stays: object[] = [];
      const made = beds.map((b) => {
        const roll = r.next();
        const status = roll < 0.8 ? 'OCCUPIED' : roll < 0.9 ? 'AVAILABLE' : roll < 0.94 ? 'RESERVED' : roll < 0.98 ? 'CLEANING' : 'MAINTENANCE';
        const changedAt = status === 'CLEANING' ? new Date(now.getTime() - r.int(5, 25) * MINUTE) : new Date(now.getTime() - r.int(3, 90) * HOUR);
        if (status === 'OCCUPIED') {
          const out = r.int(-2, 130);
          stays.push({ patientId: sick.pop()!.id, bedId: b.id, reason: r.pick(names.REASONS), admittedAt: changedAt, expectedOutAt: new Date(now.getTime() + out * HOUR), step: out < 6 ? r.pick(['READY', 'READY', 'RIDE_PENDING', 'FORMS_PENDING'] as const) : 'NOT_PLANNED', auto: true });
        }
        return { ...b, status, changedAt, readyAt: status === 'CLEANING' ? new Date(changedAt.getTime() + 45 * MINUTE) : null, auto: true };
      });
      await this.fill(m, Bed, made);
      await this.fill(m, Admission, stays);

      const waiting = r.shuffle(patients).slice(0, 14).map((p, i) => {
        const department = departments[i % departments.length];
        return { patientId: p.id, departmentId: department.id, doctorId: r.chance(0.3) ? r.pick(doctors.filter((x) => x.departmentId === department.id)).id : null, kind: r.pick(['New patient', 'Consult', 'Follow-up', 'Echocardiogram']), priority: i % 5 === 0 ? 'URGENT' : 'ROUTINE', createdAt: new Date(now.getTime() - r.int(10, 400) * HOUR) };
      });
      await this.fill(m, WaitlistEntry, waiting);
      for (let d = -7; d <= AHEAD; d++) await this.planShifts(m, addDays(today, d), tz);
      await this.history(m, r, now);
    });
  }

  /** Visits for one day: every doctor with a clinic gets a few. */
  private plan(day: string, tz: string, doctors: Pick<Staff, 'id' | 'workDays' | 'startMinute' | 'endMinute' | 'departmentId' | 'locationId'>[], patients: { id: string }[], now: Date) {
    const r = random(`day:${day}`);
    const out: Partial<Appointment>[] = [];
    const taken = new Map<string, { startsAt: Date; minutes: number }[]>();
    const left = Math.max(0, (Date.parse(day) - Date.parse(dayOf(now, tz))) / DAY);
    for (const d of doctors) {
      if (!d.workDays.includes(weekday(day))) continue;
      let minute = d.startMinute + 20 * r.int(0, 2);
      // Days further away still have more free times.
      const gap = left > 0 ? 3 + Math.min(4, left) : 2;
      while (minute < d.endMinute) {
        const kind = r.pick([...VISIT_KINDS, VISIT_KINDS[1], VISIT_KINDS[1], VISIT_KINDS[3]]);
        if (minute + kind.minutes > d.endMinute) break;
        const startsAt = at(day, minute, tz);
        const slot = { startsAt, minutes: kind.minutes };
        const patient = r.pick(patients);
        if (!(taken.get(patient.id) ?? []).some((t) => overlaps(t, slot))) {
          const id = randomUUID();
          taken.set(patient.id, [...(taken.get(patient.id) ?? []), slot]);
          out.push({ id, patientId: patient.id, doctorId: d.id, departmentId: d.departmentId, locationId: d.locationId, room: roomOf(d.id), kind: kind.name, ...slot, reason: '', auto: true, createdAt: new Date(Math.min(now.getTime(), startsAt.getTime() - r.int(2, 20) * DAY)), ...visitStory(id, startsAt, kind.minutes, now) });
        }
        minute += kind.minutes + 20 * r.int(0, gap * 2);
      }
    }
    return out;
  }

  /** What finished visits leave behind: vitals, a claim, sometimes a lab order and a note. */
  private async finish(m: EntityManager, visits: Pick<Appointment, 'id' | 'patientId' | 'doctorId' | 'kind' | 'status' | 'startsAt' | 'visitAt' | 'diagnosticsAt' | 'doneAt'>[], patients: { id: string; payer: string }[], doctors: { id: string; name: string }[], now: Date, tz: string) {
    const payer = new Map(patients.map((p) => [p.id, p.payer]));
    const doctor = new Map(doctors.map((d) => [d.id, d.name]));
    const done = visits.filter((v) => v.status === 'DONE');
    const claims = done.map((v) => {
      const kind = visitKind(v.kind)!;
      return { id: randomUUID(), patientId: v.patientId, appointmentId: v.id, payer: payer.get(v.patientId)!, service: kind.name, code: kind.code, amountCents: kind.cents, serviceAt: v.doneAt!, auto: true };
    }).sort((a, b) => a.serviceAt.getTime() - b.serviceAt.getTime());
    await this.fill(m, Claim, claims);
    await this.settle(m, claims, now, tz);
    await this.fill(m, Vital, done.map((v) => {
      const p = random(v.patientId);
      const r = random(v.id);
      const base = p.int(108, 142);
      const systolic = base + r.int(-9, 9);
      return { patientId: v.patientId, takenAt: v.visitAt!, systolic, diastolic: Math.round(systolic * 0.62) + r.int(-4, 4), pulse: p.int(60, 84) + r.int(-6, 6), oxygen: r.int(95, 99), tempTenth: r.int(362, 373), weightTenth: p.int(520, 980) + r.int(-12, 12), takenBy: 'Nurse on duty' };
    }));
    const labs = done.filter((v) => v.diagnosticsAt && random(`lab:${v.id}`).chance(0.6)).map((v) => {
      const r = random(`lab:${v.id}:kind`);
      const id = randomUUID();
      const test = r.pick(LAB_TESTS);
      const story = labStory(id, v.diagnosticsAt!, test, now);
      return { id, patientId: v.patientId, orderedById: v.doctorId, test: test.name, priority: r.chance(0.15) ? 'URGENT' : 'ROUTINE', orderedAt: v.diagnosticsAt!, auto: true, ...story, signedBy: story.signedAt ? doctor.get(v.doctorId)! : null };
    });
    await this.fill(m, LabOrder, labs);
    await this.fill(m, Note, done.filter((v) => random(`note:${v.id}`).chance(0.4)).map((v) => ({ patientId: v.patientId, author: doctor.get(v.doctorId)!, body: random(`text:${v.id}`).pick(names.NOTES), createdAt: v.doneAt! })));
  }

  /** Moves claims to where their story says they are, with the payments. */
  private async settle(m: EntityManager, claims: Pick<Claim, 'id' | 'serviceAt' | 'amountCents' | 'payer'>[], now: Date, tz: string) {
    const payments: object[] = [];
    const values: unknown[][] = [];
    for (const c of claims) {
      const s = claimStory(c, now);
      if (s.status === 'DRAFT') continue;
      if (s.paidAt) payments.push({ claimId: c.id, amountCents: c.amountCents, method: random(c.id).pick(['Bank transfer', 'Bank transfer', 'Card', 'Check']), paidAt: s.paidAt });
      const text = s.appealed && s.denialReason ? appealDraft({ reason: s.denialReason, service: 'the visit', number: claimNo(0), day: dayName(c.serviceAt, tz), amount: usd(c.amountCents) }).replace(/claim \S+ for/, 'the claim for') : null;
      values.push([c.id, s.status, s.submittedAt, s.decidedAt, s.denialReason, s.appealBy, text, s.paidCents]);
    }
    for (let i = 0; i < values.length; i += 500) {
      const part = values.slice(i, i + 500);
      const column = (n: number) => part.map((v) => v[n]);
      await m.query(
        `UPDATE claims c SET status = v.status::claim_status, submitted_at = v.submitted, decided_at = v.decided, denial_reason = v.reason, appeal_by = v.due, appeal_text = v.text, paid_cents = v.paid
         FROM unnest($1::uuid[], $2::text[], $3::timestamptz[], $4::timestamptz[], $5::text[], $6::timestamptz[], $7::text[], $8::int[]) AS v(id, status, submitted, decided, reason, due, text, paid) WHERE c.id = v.id`,
        [0, 1, 2, 3, 4, 5, 6, 7].map(column),
      );
    }
    await this.fill(m, Payment, payments);
  }

  /** Nurses for one day. Now and then a place stays empty, for the workforce agent to find. */
  private async planShifts(m: EntityManager, day: string, tz: string) {
    const r = random(`shifts:${day}`);
    const units = await m.find(Unit, { order: { name: 'ASC' } });
    const nurses = await m.find(Staff, { where: { kind: 'NURSE', active: true }, order: { name: 'ASC' } });
    const around = at(day, 0, tz).getTime();
    const near = await m.findBy(Shift, { startsAt: Between(new Date(around - 9 * DAY), new Date(around + 9 * DAY)) });
    const rows: Pick<Shift, 'staffId' | 'unitId' | 'startsAt' | 'endsAt'>[] = [];
    for (const name of ['DAY', 'NIGHT'] as const) {
      const times = shiftTimes(day, name, tz);
      for (const u of units) {
        const beds = await m.countBy(Bed, { unitId: u.id, status: 'OCCUPIED' });
        const need = nursesNeeded(beds, u.nurseRatio) - (r.chance(0.07) ? 1 : 0);
        const own = r.shuffle(nurses.filter((n) => n.unitId === u.id));
        let placed = [...near, ...rows].filter((s) => s.unitId === u.id && s.startsAt.getTime() === times.startsAt.getTime()).length;
        for (const n of own) {
          if (placed >= need) break;
          const shifts = [...near, ...rows].filter((s) => s.staffId === n.id);
          if (canWork({ shifts, maxHours: 48 }, times, 48) !== 'ok') continue;
          rows.push({ staffId: n.id, unitId: u.id, ...times });
          placed++;
        }
      }
    }
    await this.fill(m, Shift, rows);
  }

  /** Decisions of the last weeks, so the agents page has something to show. */
  private async history(m: EntityManager, r: Random, now: Date) {
    const titles: Record<AgentKind, [string, string]> = {
      SCHEDULING: ['Book a patient from the waitlist', 'A free time opened up.'],
      REMINDERS: ['Remind patients about tomorrow', 'They had not confirmed yet.'],
      CLAIMS: ['Appeal a denied claim', 'The deadline was close.'],
      BILLING: ['Submit claims from last week', 'Nobody had billed the visits.'],
      WORKFORCE: ['Add a nurse to a night shift', 'The ward was one nurse short.'],
      BEDS: ['Clean a bed first', 'The ward was almost full.'],
    };
    const reasons = ['We already solved this another way.', 'Not the right moment.', 'The patient asked for another day.'];
    const rows = AGENT_KINDS.flatMap((agent) => Array.from({ length: r.int(5, 11) }, () => {
      const decidedAt = new Date(now.getTime() - r.int(3, 29 * 24) * HOUR);
      const approved = r.chance(0.78);
      return { agent, key: `sample:${randomUUID()}`, title: titles[agent][0], summary: titles[agent][1], body: { facts: [], reasons: [], steps: [], options: [] }, action: { type: 'clean', bedId: '' }, status: approved ? 'APPROVED' : 'DISMISSED', decidedBy: r.pick(PEOPLE.slice(0, 2))[0], decidedAt, reason: approved ? null : r.pick(reasons), createdAt: new Date(decidedAt.getTime() - r.int(10, 300) * MINUTE) };
    }));
    await this.fill(m, Suggestion, rows);
    await this.fill(m, AuditLog, rows.filter((s) => s.status === 'APPROVED').map((s) => ({ actor: s.decidedBy, agent: s.agent, area: 'agents', action: 'Approved a suggestion', detail: s.title, at: s.decidedAt })));
  }

  /** Once a minute: moves the sample data to where it would be by now. */
  async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      const { now, tz, day } = await this.clock.today();
      await this.db.transaction(async (m) => {
        const [{ free }] = await m.query<{ free: boolean }[]>(`SELECT pg_try_advisory_xact_lock(7) AS free`);
        if (!free) return;
        await this.addDays(m, now, tz, day);
        await this.moveVisits(m, now, tz);
        await this.moveLabs(m, now);
        await this.moveBeds(m, now);
        // Claims move slowly, so every ten minutes is enough.
        if (now.getUTCMinutes() % 10 === 0) await this.moveClaims(m, now, tz);
      });
    } catch (error) {
      this.logger.error(error);
    } finally {
      this.busy = false;
    }
  }

  private async addDays(m: EntityManager, now: Date, tz: string, today: string) {
    const [{ last }] = await m.query<{ last: Date | null }[]>(`SELECT max(starts_at) AS last FROM appointments WHERE auto`);
    // After a long pause only the recent days are filled in.
    let next = last ? addDays(dayOf(last, tz), 1) : today;
    if (next < addDays(today, -PAST)) next = addDays(today, -PAST);
    if (next > addDays(today, AHEAD)) return;
    const doctors = await m.findBy(Staff, { kind: 'DOCTOR', active: true });
    const patients = await m.find(Patient, { select: { id: true, payer: true } });
    for (; next <= addDays(today, AHEAD); next = addDays(next, 1)) {
      const visits = this.plan(next, tz, doctors, patients, now);
      await this.fill(m, Appointment, visits);
      await this.finish(m, visits as Appointment[], patients, doctors, now, tz);
      await this.planShifts(m, next, tz);
    }
  }

  private async moveVisits(m: EntityManager, now: Date, tz: string) {
    const open = await m.find(Appointment, { where: { auto: true, startsAt: LessThan(new Date(now.getTime() + 2 * DAY)), status: Not(In(['DONE', 'CANCELLED', 'NO_SHOW'])) } });
    const finished: Appointment[] = [];
    for (const v of open) {
      const story = visitStory(v.id, v.startsAt, v.minutes, now);
      if (story.status === v.status) continue;
      const { affected } = await m.update(Appointment, { id: v.id, status: v.status, auto: true }, story);
      if (affected && story.status === 'DONE') finished.push({ ...v, ...story });
    }
    if (finished.length === 0) return;
    const patients = await m.find(Patient, { where: { id: In(finished.map((f) => f.patientId)) }, select: { id: true, payer: true } });
    const doctors = await m.find(Staff, { where: { id: In(finished.map((f) => f.doctorId)) }, select: { id: true, name: true } });
    await this.finish(m, finished, patients, doctors, now, tz);
  }

  private async moveLabs(m: EntityManager, now: Date) {
    const open = await m.find(LabOrder, { where: { auto: true, status: Not('SIGNED') }, relations: { orderedBy: true } });
    for (const l of open) {
      const story = labStory(l.id, l.orderedAt, labTest(l.test), now);
      if (story.status !== l.status) await m.update(LabOrder, { id: l.id, status: l.status, auto: true }, { ...story, signedBy: story.signedAt ? l.orderedBy.name : null });
    }
  }

  private async moveClaims(m: EntityManager, now: Date, tz: string) {
    const open = await m.findBy(Claim, { auto: true, status: Not('PAID') });
    const moved = open.filter((c) => {
      const s = claimStory(c, now);
      return s.status !== c.status || s.decidedAt?.getTime() !== c.decidedAt?.getTime();
    });
    await this.settle(m, moved, now, tz);
  }

  /** Cleaned beds open up, planned discharges leave, and now and then someone is admitted. */
  private async moveBeds(m: EntityManager, now: Date) {
    const r = random(Math.floor(now.getTime() / MINUTE));
    const beds = await m.findBy(Bed, { auto: true });
    const cleaned = beds.filter((b) => b.status === 'CLEANING' && b.readyAt && b.readyAt.getTime() + 5 * MINUTE < now.getTime());
    if (cleaned.length) await m.update(Bed, { id: In(cleaned.map((b) => b.id)), status: 'CLEANING' }, { status: 'AVAILABLE', changedAt: now, readyAt: null, cleanFirst: false });
    const taken = beds.filter((b) => b.status === 'OCCUPIED').length;
    if (!r.chance(0.12)) return;
    if (taken > beds.length * 0.74) {
      const leaving = await m.findOne(Admission, { where: { auto: true, dischargedAt: IsNull(), expectedOutAt: LessThan(new Date(now.getTime() + 2 * HOUR)) }, order: { expectedOutAt: 'ASC' } });
      if (leaving) {
        await m.update(Admission, { id: leaving.id }, { step: 'READY', dischargedAt: now });
        await m.update(Bed, { id: leaving.bedId }, { status: 'CLEANING', changedAt: now, readyAt: new Date(now.getTime() + 45 * MINUTE) });
      }
    }
    const free = beds.find((b) => b.status === 'AVAILABLE');
    if (free && taken < beds.length * 0.82) {
      const [patient] = await m.query<{ id: string }[]>(`SELECT p.id FROM patients p WHERE NOT EXISTS (SELECT 1 FROM admissions a WHERE a.patient_id = p.id AND a.discharged_at IS NULL) ORDER BY md5(p.id::text || $1) LIMIT 1`, [String(r.int(0, 1e9))]);
      if (!patient) return;
      await m.insert(Admission, { patientId: patient.id, bedId: free.id, reason: r.pick(names.REASONS), admittedAt: now, expectedOutAt: new Date(now.getTime() + r.int(20, 130) * HOUR), auto: true });
      await m.update(Bed, { id: free.id }, { status: 'OCCUPIED', changedAt: now });
    }
  }
}
