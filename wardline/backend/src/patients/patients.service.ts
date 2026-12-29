import { Injectable } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { AuditService } from '../common/audit.service.js';
import { ClockService } from '../common/clock.service.js';
import { like } from '../common/fields.js';
import { clash, missing, wrong } from '../common/problem.js';
import { flagOf, labTest } from '../core/labs.js';
import { claimNo, mrn } from '../core/money.js';
import { can } from '../core/permissions.js';
import { INSIDE } from '../core/visits.js';
import { Admission, Appointment, type ClaimStatus, LabOrder, Medication, Message, Note, Patient, type Sex, Staff, type User, type VisitStatus, Vital } from '../entities/index.js';

const PAGE = 20;
export type PatientFilter = 'all' | 'today' | 'inside' | 'admitted';
type Input = { name: string; birthDate: string; sex: Sex; phone: string; email: string; address: string; language: string; payer: string; memberId: string; allergies: string[]; doctorId: string | null };

/** Contact details are hidden until somebody gives a reason to see them. */
const mask = (p: Patient) => ({
  birthDate: `${p.birthDate.slice(0, 4)}-••-••`,
  phone: `••• ••• ${p.phone.slice(-4)}`,
  email: p.email.replace(/^(.).*(@.*)$/, '$1•••$2'),
  address: '••••••',
  memberId: `•••${p.memberId.slice(-3)}`,
});

@Injectable()
export class PatientsService {
  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
  ) {}

  async list(filter: { q: string; show: PatientFilter; page: number }) {
    const { from, to, now } = await this.clock.today();
    const digits = filter.q.replace(/^mrn\s*/i, '');
    const params = [from, to, now, like(filter.q), /^\d{1,9}$/.test(digits) ? Number(digits) - 700_000 : -1, filter.show];
    const base = `
      FROM patients p
      LEFT JOIN staff d ON d.id = p.doctor_id
      LEFT JOIN LATERAL (SELECT a.id, a.status, a.starts_at FROM appointments a WHERE a.patient_id = p.id AND a.starts_at >= $1 AND a.starts_at < $2 AND a.status <> 'CANCELLED' ORDER BY a.starts_at LIMIT 1) t ON true
      LEFT JOIN LATERAL (SELECT a.starts_at, a.kind FROM appointments a WHERE a.patient_id = p.id AND a.starts_at > $3 AND a.status IN ('BOOKED', 'CONFIRMED') ORDER BY a.starts_at LIMIT 1) n ON true
      LEFT JOIN LATERAL (SELECT a.starts_at FROM appointments a WHERE a.patient_id = p.id AND a.status = 'DONE' ORDER BY a.starts_at DESC LIMIT 1) l ON true
      LEFT JOIN LATERAL (SELECT b.label FROM admissions x JOIN beds b ON b.id = x.bed_id WHERE x.patient_id = p.id AND x.discharged_at IS NULL LIMIT 1) bed ON true
      WHERE (p.name ILIKE $4 OR p.number = $5)
        AND ($6 <> 'today' OR t.id IS NOT NULL)
        AND ($6 <> 'inside' OR t.status IN ('CHECKED_IN', 'IN_VISIT', 'DIAGNOSTICS', 'CHECKOUT'))
        AND ($6 <> 'admitted' OR bed.label IS NOT NULL)`;
    const [rows, [{ total }]] = await Promise.all([
      this.db.query<{ id: string; number: number; name: string; age: number; sex: Sex; payer: string; doctor: string | null; bed: string | null; todayStatus: VisitStatus | null; todayAt: Date | null; nextAt: Date | null; nextKind: string | null; lastAt: Date | null }[]>(
        `SELECT p.id, p.number, p.name, date_part('year', age($3::date, p.birth_date))::int AS age, p.sex, p.payer, d.name AS doctor, bed.label AS bed, t.status AS "todayStatus", t.starts_at AS "todayAt", n.starts_at AS "nextAt", n.kind AS "nextKind", l.starts_at AS "lastAt"
         ${base}
         ORDER BY CASE WHEN $6 IN ('today', 'inside') THEN t.starts_at END, p.name, p.id LIMIT ${PAGE} OFFSET ${filter.page * PAGE}`,
        params,
      ),
      this.db.query<{ total: number }[]>(`SELECT count(*)::int AS total ${base}`, params),
    ]);
    return { patients: rows.map(({ number, ...p }) => ({ ...p, mrn: mrn(number) })), total, page: filter.page, pages: Math.ceil(total / PAGE) };
  }

  /** How many patients each filter shows. */
  async counts() {
    const { from, to } = await this.clock.today();
    const [row] = await this.db.query<Record<PatientFilter, number>[]>(
      `SELECT (SELECT count(*)::int FROM patients) AS "all",
        (SELECT count(DISTINCT patient_id)::int FROM appointments WHERE starts_at >= $1 AND starts_at < $2 AND status <> 'CANCELLED') AS today,
        (SELECT count(DISTINCT patient_id)::int FROM appointments WHERE starts_at >= $1 AND starts_at < $2 AND status::text = ANY($3)) AS inside,
        (SELECT count(*)::int FROM admissions WHERE discharged_at IS NULL) AS admitted`,
      [from, to, INSIDE],
    );
    return row;
  }

  private async find(id: string) {
    const patient = await this.db.getRepository(Patient).findOne({ where: { id }, relations: { doctor: true } });
    if (!patient) throw missing('patient');
    return patient;
  }

  async one(user: User, id: string) {
    const p = await this.find(id);
    const m = this.db.manager;
    const { now } = await this.clock.today();
    const [visits, admission, messages, money, clinical] = await Promise.all([
      m.find(Appointment, { where: { patientId: id }, relations: { doctor: true, department: true, location: true }, order: { startsAt: 'DESC' }, take: 40 }),
      m.findOne(Admission, { where: { patientId: id, dischargedAt: IsNull() }, relations: { bed: { unit: true } } }),
      m.find(Message, { where: { patientId: id }, order: { createdAt: 'DESC' }, take: 10 }),
      can(user.role, 'claims')
        ? m.query<{ id: string; number: number; service: string; amountCents: number; paidCents: number; status: ClaimStatus; serviceAt: Date }[]>(`SELECT id, number, service, amount_cents AS "amountCents", paid_cents AS "paidCents", status, service_at AS "serviceAt" FROM claims WHERE patient_id = $1 ORDER BY service_at DESC LIMIT 20`, [id])
        : null,
      can(user.role, 'clinical') ? this.clinical(id) : null,
    ]);
    const team = new Map<string, { id: string; name: string; title: string; visits: number }>();
    for (const v of visits) {
      const seen = team.get(v.doctorId);
      if (seen) seen.visits++;
      else team.set(v.doctorId, { id: v.doctorId, name: v.doctor.name, title: v.doctor.title, visits: 1 });
    }
    const born = new Date(`${p.birthDate}T00:00:00Z`);
    const age = now.getUTCFullYear() - born.getUTCFullYear() - (now.getUTCMonth() * 100 + now.getUTCDate() < born.getUTCMonth() * 100 + born.getUTCDate() ? 1 : 0);
    return {
      patient: { id: p.id, mrn: mrn(p.number), name: p.name, age, sex: p.sex, language: p.language, payer: p.payer, allergies: can(user.role, 'clinical') ? p.allergies : null, doctor: p.doctor && { id: p.doctor.id, name: p.doctor.name }, contact: mask(p) },
      visits: visits.map((v) => ({ id: v.id, kind: v.kind, status: v.status, startsAt: v.startsAt, minutes: v.minutes, room: v.room, reason: v.reason, doctorId: v.doctorId, doctor: v.doctor.name, department: v.department.name, location: v.location.short, checkedInAt: v.checkedInAt, visitAt: v.visitAt, diagnosticsAt: v.diagnosticsAt, checkoutAt: v.checkoutAt, doneAt: v.doneAt })),
      admission: admission && { id: admission.id, bed: admission.bed.label, unit: admission.bed.unit.name, reason: admission.reason, admittedAt: admission.admittedAt, expectedOutAt: admission.expectedOutAt, step: admission.step },
      team: [...team.values()].sort((a, b) => b.visits - a.visits).slice(0, 6),
      messages: messages.map(({ id: key, body, createdAt }) => ({ id: key, body, createdAt })),
      claims: money && money.map(({ number, ...c }) => ({ ...c, number: claimNo(number) })),
      clinical,
    };
  }

  private async clinical(patientId: string) {
    const m = this.db.manager;
    const [vitals, medications, notes, labs] = await Promise.all([
      m.find(Vital, { where: { patientId }, order: { takenAt: 'DESC' }, take: 12 }),
      m.find(Medication, { where: { patientId }, order: { stoppedAt: { direction: 'DESC', nulls: 'FIRST' }, startedAt: 'DESC' } }),
      m.find(Note, { where: { patientId }, order: { createdAt: 'DESC' }, take: 20 }),
      m.find(LabOrder, { where: { patientId }, order: { orderedAt: 'DESC' }, take: 12 }),
    ]);
    return {
      vitals: vitals.reverse(),
      medications,
      notes,
      labs: labs.map((l) => {
        const t = labTest(l.test);
        return { id: l.id, test: l.test, status: l.status, value: l.value, unit: t.unit, low: t.low, high: t.high, flag: l.value === null ? null : flagOf(t, l.value), orderedAt: l.orderedAt };
      }),
    };
  }

  /** Shows the contact details once and writes down who asked and why. */
  async reveal(user: User, id: string, reason: string) {
    const p = await this.find(id);
    await this.audit.log(this.db.manager, user, 'contacts', 'Opened contact details', `${mrn(p.number)}: ${reason}`, id);
    const { birthDate, phone, email, address, memberId } = p;
    return { birthDate, phone, email, address, memberId };
  }

  private async checkInput(input: Partial<Input>) {
    if (input.birthDate && input.birthDate > new Date().toISOString().slice(0, 10)) throw wrong('The birth date is in the future.', 'birthDate');
    if (input.doctorId && !(await this.db.getRepository(Staff).existsBy({ id: input.doctorId, kind: 'DOCTOR' }))) throw wrong('Pick a doctor.', 'doctorId');
  }

  async add(user: User, input: Input) {
    await this.checkInput(input);
    return this.db.transaction(async (m) => {
      if (await m.existsBy(Patient, { name: input.name, birthDate: input.birthDate })) throw clash('A patient with this name and birth date is already here.', 'name');
      const made = await m.save(m.create(Patient, input));
      await this.audit.log(m, user, 'patients', 'Added a patient', mrn(made.number), made.id);
      return { id: made.id };
    });
  }

  async update(user: User, id: string, change: Partial<Input>) {
    await this.checkInput(change);
    const p = await this.find(id);
    await this.db.transaction(async (m) => {
      await m.update(Patient, { id }, change);
      await this.audit.log(m, user, 'patients', 'Changed a patient', `${mrn(p.number)}: ${Object.keys(change).join(', ')}`, id);
    });
    return { ok: true };
  }

  async addVitals(user: User, patientId: string, v: Pick<Vital, 'systolic' | 'diastolic' | 'pulse' | 'oxygen' | 'tempTenth' | 'weightTenth'>) {
    if (v.diastolic >= v.systolic) throw wrong('The lower number has to be below the upper one.', 'diastolic');
    const p = await this.find(patientId);
    await this.db.transaction(async (m) => {
      await m.insert(Vital, { ...v, patientId, takenAt: new Date(), takenBy: user.name });
      await this.audit.log(m, user, 'clinical', 'Recorded vitals', mrn(p.number), patientId);
    });
    return { ok: true };
  }

  async addNote(user: User, patientId: string, body: string) {
    const p = await this.find(patientId);
    await this.db.transaction(async (m) => {
      await m.insert(Note, { patientId, author: user.name, body });
      await this.audit.log(m, user, 'clinical', 'Wrote a note', mrn(p.number), patientId);
    });
    return { ok: true };
  }

  async addMedication(user: User, patientId: string, input: { name: string; dose: string; schedule: string }) {
    const p = await this.find(patientId);
    // A simple safety net: the same word in the allergies and the name.
    const clashing = p.allergies.find((a) => input.name.toLowerCase().includes(a.toLowerCase()) || a.toLowerCase().includes(input.name.toLowerCase()));
    if (clashing) throw wrong(`This patient is allergic to ${clashing}.`, 'name');
    await this.db.transaction(async (m) => {
      await m.insert(Medication, { ...input, patientId, startedAt: new Date(), addedBy: user.name });
      await this.audit.log(m, user, 'clinical', 'Added a medication', `${mrn(p.number)}: ${input.name}`, patientId);
    });
    return { ok: true };
  }

  async stopMedication(user: User, id: string) {
    await this.db.transaction(async (m) => {
      const med = await m.findOneBy(Medication, { id });
      if (!med) throw missing('medication');
      if (med.stoppedAt) throw clash('This medication was already stopped.');
      await m.update(Medication, { id }, { stoppedAt: new Date() });
      await this.audit.log(m, user, 'clinical', 'Stopped a medication', med.name, med.patientId);
    });
    return { ok: true };
  }
}
