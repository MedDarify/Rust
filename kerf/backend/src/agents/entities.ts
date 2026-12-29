import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { Cents, Moment } from '../common/database.js';
import type { AgentKind } from '../core/access.js';
import type { Fact } from '../gen/kerf/agents.js';
import type { Action } from './rules.js';

@Entity()
export class Suggestion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'text' }) key: string;
  @Column({ type: 'text' }) agent: AgentKind;
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'text' }) reason: string;
  @Column({ type: 'text' }) effect: string;
  @Column({ type: 'jsonb' }) facts: Fact[];
  @Column({ type: 'jsonb' }) action: Action;
  @Column({ type: 'text' }) target: string;
  @Cents({ nullable: true }) amount: number | null;
  @Index() @Column({ type: 'text', default: 'PENDING' }) status: 'PENDING' | 'DONE' | 'REJECTED' | 'EXPIRED' | 'FAILED';
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Moment({ nullable: true }) decidedAt: Date | null;
  @Column({ type: 'text', nullable: true }) decidedBy: string | null;
  @Column({ type: 'text', nullable: true }) note: string | null;
  @Column({ default: false }) automatic: boolean;
}

@Entity()
export class Agent {
  @PrimaryColumn({ type: 'text' }) kind: AgentKind;
  @Column({ default: true }) enabled: boolean;
  /** May act without a person, up to the limit. */
  @Column({ default: false }) automatic: boolean;
  @Cents({ default: 0 }) limit: number;
  @Moment({ nullable: true }) lastLook: Date | null;
}
