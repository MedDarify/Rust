import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { OrderKind } from '../shared/events.js';

/** One text or email. The table belongs to the courier alone. */
@Entity({ name: 'job', schema: 'courier' })
@Index(['due'], { where: `state = 'WAITING'` })
export class Job {
  /** The id of the order, so the same order makes only one job. */
  @PrimaryColumn({ type: 'text' }) id: string;
  @Column({ type: 'text' }) ref: string;
  @Column({ type: 'text' }) kind: OrderKind;
  @Column({ type: 'text', nullable: true }) personId: string | null;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text' }) via: 'TEXT' | 'EMAIL';
  @Column({ type: 'text' }) to: string;
  @Column({ type: 'text', default: '' }) subject: string;
  @Column({ type: 'text' }) text: string;
  @Column({ type: 'text', default: 'WAITING' }) state: 'WAITING' | 'SENT' | 'STOPPED';
  @Column({ type: 'text', default: '' }) why: string;
  @Column({ type: 'timestamptz' }) due: Date;
  @Column({ type: 'timestamptz', nullable: true }) doneAt: Date | null;
}
