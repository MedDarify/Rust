import { Column, Entity, Generated, Index, PrimaryGeneratedColumn } from 'typeorm';
import { At, Id, Maybe, Now, OneOf, To } from './columns.js';
import { DISCHARGE_STEPS, LAB_STATUSES, PRIORITIES, SEXES, VISIT_STATUSES, WAIT_STATUSES, type DischargeStep, type LabStatus, type Priority, type Sex, type VisitStatus, type WaitStatus } from './enums.js';
import { Bed, Department, Location, Staff } from './places.js';

// Rows with auto = true are moved along by the demo clock (src/demo). As soon as a person
// changes one, auto becomes false and the clock leaves it alone.

@Entity('patients')
export class Patient {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('int', { unique: true }) @Generated('increment') number: number;
  @Index() @Column('text') name: string;
  /** "1958-04-12" */
  @Column('date') birthDate: string;
  @OneOf(SEXES, 'sex') sex: Sex;
  @Column('text') phone: string;
  @Column('text') email: string;
  @Column('text') address: string;
  @Column('text') language: string;
  @Column('text') payer: string;
  @Column('text') memberId: string;
  @Column('text', { array: true, default: '{}' }) allergies: string[];
  @Id({ nullable: true }) doctorId: string | null;
  @To(() => Staff, 'doctor_id', { nullable: true }) doctor: Staff | null;
  @Now() createdAt: Date;
}

@Entity('appointments')
@Index(['doctorId', 'startsAt'])
@Index(['patientId', 'startsAt'])
export class Appointment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @Id() doctorId: string;
  @To(() => Staff, 'doctor_id') doctor: Staff;
  @Id() departmentId: string;
  @To(() => Department, 'department_id') department: Department;
  @Id() locationId: string;
  @To(() => Location, 'location_id') location: Location;
  @Column('text') kind: string;
  @Column('text') room: string;
  @Index() @At() startsAt: Date;
  @Column('int') minutes: number;
  @OneOf(VISIT_STATUSES, 'visit_status', { default: 'BOOKED' }) status: VisitStatus;
  @Column('text', { default: '' }) reason: string;
  @Maybe() checkedInAt: Date | null;
  @Maybe() visitAt: Date | null;
  @Maybe() diagnosticsAt: Date | null;
  @Maybe() checkoutAt: Date | null;
  @Maybe() doneAt: Date | null;
  @Maybe() cancelledAt: Date | null;
  @Maybe() reminderSentAt: Date | null;
  @Column('boolean', { default: false }) auto: boolean;
  @Now() createdAt: Date;
}

@Entity('waitlist')
export class WaitlistEntry {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @Id() departmentId: string;
  @To(() => Department, 'department_id') department: Department;
  /** Empty when any doctor of the department will do. */
  @Id({ nullable: true }) doctorId: string | null;
  @To(() => Staff, 'doctor_id', { nullable: true }) doctor: Staff | null;
  @Column('text') kind: string;
  @OneOf(PRIORITIES, 'priority', { default: 'ROUTINE' }) priority: Priority;
  @OneOf(WAIT_STATUSES, 'wait_status', { default: 'WAITING' }) status: WaitStatus;
  @Now() createdAt: Date;
}

@Entity('vitals')
@Index(['patientId', 'takenAt'])
export class Vital {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @At() takenAt: Date;
  @Column('int') systolic: number;
  @Column('int') diastolic: number;
  @Column('int') pulse: number;
  @Column('int') oxygen: number;
  /** 36.8 °C is 368. */
  @Column('int') tempTenth: number;
  /** 72.5 kg is 725. */
  @Column('int') weightTenth: number;
  @Column('text') takenBy: string;
}

@Entity('medications')
export class Medication {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @Column('text') name: string;
  @Column('text') dose: string;
  @Column('text') schedule: string;
  @At() startedAt: Date;
  @Maybe() stoppedAt: Date | null;
  @Column('text') addedBy: string;
}

@Entity('notes')
@Index(['patientId', 'createdAt'])
export class Note {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @Column('text') author: string;
  @Column('text') body: string;
  @Now() createdAt: Date;
}

/** Text for a patient. Nothing is sent: a real SMS or email service would pick these up. */
@Entity('messages')
@Index(['patientId', 'createdAt'])
export class Message {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @Column('text') body: string;
  @Now() createdAt: Date;
}

@Entity('admissions')
@Index(['bedId', 'dischargedAt'])
// One patient in a bed, and one bed for a patient.
@Index('one_patient_in_a_bed', ['bedId'], { unique: true, where: 'discharged_at IS NULL' })
@Index('one_bed_for_a_patient', ['patientId'], { unique: true, where: 'discharged_at IS NULL' })
export class Admission {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @Id() bedId: string;
  @To(() => Bed, 'bed_id') bed: Bed;
  @Column('text') reason: string;
  @At() admittedAt: Date;
  @At() expectedOutAt: Date;
  @OneOf(DISCHARGE_STEPS, 'discharge_step', { default: 'NOT_PLANNED' }) step: DischargeStep;
  @Maybe() dischargedAt: Date | null;
  @Column('boolean', { default: false }) auto: boolean;
}

@Entity('lab_orders')
@Index(['status', 'orderedAt'])
@Index(['patientId', 'orderedAt'])
export class LabOrder {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('int', { unique: true }) @Generated('increment') number: number;
  @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @Id() orderedById: string;
  @To(() => Staff, 'ordered_by_id') orderedBy: Staff;
  @Column('text') test: string;
  @OneOf(PRIORITIES, 'priority', { default: 'ROUTINE' }) priority: Priority;
  @OneOf(LAB_STATUSES, 'lab_status', { default: 'ORDERED' }) status: LabStatus;
  @Column('float8', { nullable: true }) value: number | null;
  @At() orderedAt: Date;
  @Maybe() collectedAt: Date | null;
  @Maybe() inLabAt: Date | null;
  @Maybe() resultedAt: Date | null;
  @Maybe() signedAt: Date | null;
  @Column('text', { nullable: true }) signedBy: string | null;
  @Column('text', { default: '' }) comment: string;
  @Column('boolean', { default: false }) auto: boolean;
}
