import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { CHANNELS, type Channel, type Memory, type Who } from '../../shared/events.js';
import type { AnswerState, Asker, Mark, Outcome } from '../../views.js';
import { At, Id, Maybe, Now, OneOf, To } from './columns.js';
import { Person } from './people.js';

export const ANSWER_STATES = ['WAITING', 'APPROVED', 'REFUSED'] as const;
export const OUTCOMES = ['BOOKED', 'HANDED', 'ANSWERED'] as const;

@Entity()
@Index(['startedAt'])
export class Talk {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => Person, 'person_id', { nullable: true, onDelete: 'CASCADE' }) person: Person | null;
  @Id({ nullable: true }) personId: string | null;
  @OneOf(CHANNELS, 'channel') channel: Channel;
  @At() startedAt: Date;
  @At() lastAt: Date;
  @Maybe() endedAt: Date | null;
  @Column({ type: 'text', default: '' }) subject: string;
  /** The talk in one line. */
  @Column({ type: 'text', default: '' }) short: string;
  @Column({ type: 'text', default: 'ANSWERED' }) outcome: Outcome;
  @Column({ type: 'jsonb', default: [] }) marks: Mark[];
  @Column({ type: 'jsonb', default: {} }) memory: Memory;
  /** 1 and -1: what the owner thought of it. */
  @Column({ type: 'int', nullable: true }) rating: number | null;
  @Column({ type: 'text', default: '' }) ratingNote: string;
  /** Outside opening hours. */
  @Column({ type: 'boolean', default: false }) closed: boolean;
  /** The owner tries a helper. It counts nowhere. */
  @Column({ type: 'boolean', default: false }) test: boolean;
  /** The shop wrote first: a reminder, or an answer that took a while. */
  @Column({ type: 'boolean', default: false }) ours: boolean;
  /** Someone of the shop answers here now, so the helper stays quiet. */
  @Column({ type: 'boolean', default: false }) taken: boolean;
  /** The line that a helper is thinking about. A person can write more in the meantime. */
  @Id({ nullable: true }) asking: string | null;
  /** Everything up to this line was handed to a helper or answered by a person. */
  @Column({ type: 'bigint', default: 0 }) upTo: string;
  /** The secret of the person on the other side. */
  @Column({ type: 'text', unique: true, nullable: true }) token: string | null;
}

@Entity()
@Index(['talkId', 'seq'])
export class Line {
  @PrimaryGeneratedColumn('uuid') id: string;
  @PrimaryGeneratedColumn({ type: 'bigint' }) seq: string;
  @To(() => Talk, 'talk_id', { onDelete: 'CASCADE' }) talk: Talk;
  @Id() talkId: string;
  @Column({ type: 'text' }) who: Who;
  @Column({ type: 'text' }) text: string;
  @Id({ nullable: true }) answerId: string | null;
  @Now() at: Date;
}

/** An answer the helpers may use, or would like to use. */
@Entity()
export class Answer {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) question: string;
  @Column({ type: 'text' }) text: string;
  @OneOf(ANSWER_STATES, 'answer_state', { default: 'WAITING' }) state: AnswerState;
  @Column({ type: 'text', default: '' }) source: string;
  /** How people put it. */
  @Column({ type: 'jsonb', default: [] }) quotes: string[];
  @Column({ type: 'jsonb', default: [] }) askers: Asker[];
  @Column({ type: 'int', default: 0 }) uses: number;
  @Now() createdAt: Date;
  @Now() updatedAt: Date;
}
