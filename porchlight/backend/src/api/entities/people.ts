import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { CHANNELS, type Channel, type Fact } from '../../shared/events.js';
import type { Face, LeadState, PersonKind, Trade, VisitState } from '../../views.js';
import { At, Id, Maybe, Now, OneOf, To } from './columns.js';

export const KINDS = ['NEW', 'CUSTOMER'] as const;
export const VISIT_STATES = ['BOOKED', 'CONFIRMED', 'DONE', 'CANCELLED'] as const;
export const LEAD_STATES = ['WAITING', 'SENT', 'OPENED', 'REPLIED', 'SKIPPED'] as const;

@Entity()
@Index(['waitingSince'])
export class Person {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text', nullable: true }) phone: string | null;
  @Column({ type: 'text', nullable: true }) email: string | null;
  @Column({ type: 'text', default: '' }) address: string;
  @Column({ type: 'jsonb' }) face: Face;
  @OneOf(KINDS, 'person_kind', { default: 'NEW' }) kind: PersonKind;
  @OneOf(CHANNELS, 'channel', { nullable: true }) channel: Channel | null;
  /** What the person wants, in one line. A helper writes it. */
  @Column({ type: 'text', default: '' }) want: string;
  @Column({ type: 'jsonb', default: [] }) facts: Fact[];
  /** Things worth asking in the next talk. */
  @Column({ type: 'jsonb', default: [] }) asks: string[];
  @Column({ type: 'text', default: '' }) step: string;
  @Maybe() stepBy: Date | null;
  /** Set while the person waits for an answer from the shop. */
  @Maybe() waitingSince: Date | null;
  @Column({ type: 'boolean', default: false }) leaveAlone: boolean;
  @Now() firstSeen: Date;
  @Now() lastSeen: Date;
}

@Entity()
@Index(['start'])
export class Visit {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => Person, 'person_id', { onDelete: 'CASCADE' }) person: Person;
  @Id() personId: string;
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'text', default: '' }) place: string;
  @At() start: Date;
  @At() end: Date;
  @OneOf(VISIT_STATES, 'visit_state', { default: 'BOOKED' }) state: VisitState;
  @Column({ type: 'text' }) by: 'HELPER' | 'OWNER';
  @Maybe() remindedAt: Date | null;
  /** The secret in the link that the person gets in the reminder. */
  @Column({ type: 'text', unique: true }) token: string;
  @Now() createdAt: Date;
}

/** A local business that the finder would like to write to. */
@Entity()
export class Lead {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) business: string;
  @Column({ type: 'text' }) trade: Trade;
  @Column({ type: 'text' }) place: string;
  @Column({ type: 'text' }) email: string;
  @Column({ type: 'text' }) reason: string;
  @Column({ type: 'text' }) subject: string;
  @Column({ type: 'text' }) body: string;
  @OneOf(LEAD_STATES, 'lead_state', { default: 'WAITING' }) state: LeadState;
  @Column({ type: 'text', default: '' }) reply: string;
  @Now() at: Date;
}

/** A business that looked at the website. */
@Entity()
export class Lookup {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) business: string;
  @Column({ type: 'text' }) trade: Trade;
  @Column({ type: 'text' }) place: string;
  @Column({ type: 'text' }) page: string;
  @Column({ type: 'int' }) pages: number;
  @Column({ type: 'int' }) seconds: number;
  @At() at: Date;
}
