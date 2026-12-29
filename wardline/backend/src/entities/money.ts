import { Column, Entity, Generated, Index, PrimaryGeneratedColumn } from 'typeorm';
import { Appointment, Patient } from './care.js';
import { At, Id, Maybe, OneOf, To } from './columns.js';
import { CLAIM_STATUSES, type ClaimStatus } from './enums.js';

/** What a visit costs and how far the payment is. All amounts are in cents. */
@Entity('claims')
@Index(['status', 'serviceAt'])
export class Claim {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('int', { unique: true }) @Generated('increment') number: number;
  @Index() @Id() patientId: string;
  @To(() => Patient, 'patient_id') patient: Patient;
  @Id({ nullable: true, unique: true }) appointmentId: string | null;
  @To(() => Appointment, 'appointment_id', { nullable: true }) appointment: Appointment | null;
  @Column('text') payer: string;
  @Column('text') service: string;
  @Column('text') code: string;
  @Column('int') amountCents: number;
  @Column('int', { default: 0 }) paidCents: number;
  @OneOf(CLAIM_STATUSES, 'claim_status', { default: 'DRAFT' }) status: ClaimStatus;
  @Column('text', { nullable: true }) denialReason: string | null;
  @Column('text', { nullable: true }) appealText: string | null;
  /** The last day to answer a denial. */
  @Maybe() appealBy: Date | null;
  @At() serviceAt: Date;
  @Maybe() submittedAt: Date | null;
  @Maybe() decidedAt: Date | null;
  @Column('boolean', { default: false }) auto: boolean;
}

@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Id() claimId: string;
  @To(() => Claim, 'claim_id') claim: Claim;
  @Column('int') amountCents: number;
  @Column('text') method: string;
  @Index() @At() paidAt: Date;
}
