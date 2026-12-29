import { Column, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { At, Maybe, Now } from './columns.js';

/**
 * Messages for Kafka, written in the same transaction as the change they tell about.
 * So there is never a change without its message, and never a message about something that did not happen.
 */
@Entity()
@Index(['id'], { where: 'sent_at IS NULL' })
export class Outbox {
  @PrimaryGeneratedColumn({ type: 'bigint' }) id: string;
  @Column({ type: 'text', default: () => 'gen_random_uuid()' }) messageId: string;
  @Column({ type: 'text' }) topic: string;
  @Column({ type: 'text' }) key: string;
  @Column({ type: 'text' }) type: string;
  @Column({ type: 'jsonb', nullable: true }) data: unknown;
  @Column({ type: 'jsonb', default: {} }) trace: Record<string, string>;
  @Now() at: Date;
  @Maybe() sentAt: Date | null;
}

/** Messages that were handled. Kafka can bring one twice; the second time nothing happens. */
@Entity()
export class Seen {
  @PrimaryColumn({ type: 'text' }) id: string;
  @Now() at: Date;
}

/** The last messages of all topics, for the page "Behind the scenes". */
@Entity()
export class Activity {
  @PrimaryGeneratedColumn({ type: 'bigint' }) id: string;
  @Column({ type: 'text' }) topic: string;
  @Column({ type: 'int' }) partition: number;
  @Column({ type: 'text' }) offset: string;
  @Column({ type: 'text' }) key: string;
  @Column({ type: 'text' }) type: string;
  @Column({ type: 'text' }) from: string;
  @Column({ type: 'jsonb', nullable: true }) data: unknown;
  @At() sentAt: Date;
  @Now() at: Date;
}
