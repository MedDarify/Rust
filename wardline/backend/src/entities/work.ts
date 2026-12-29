import { Column, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import type { Action, Body } from '../core/agents.js';
import { Maybe, Now, OneOf } from './columns.js';
import { AGENT_KIND_LIST, SUGGESTION_STATUSES, type AgentKind, type SuggestionStatus } from './enums.js';

@Entity('agents')
export class Agent {
  @PrimaryColumn({ type: 'enum', enum: AGENT_KIND_LIST as unknown as string[], enumName: 'agent_kind' }) kind: AgentKind;
  @Column('boolean', { default: true }) on: boolean;
  /** One number the agent works within. What it means is in src/core/agents.ts. */
  @Column('int') limit: number;
  @Maybe() lastRunAt: Date | null;
}

@Entity('suggestions')
@Index(['status', 'createdAt'])
export class Suggestion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @OneOf(AGENT_KIND_LIST, 'agent_kind') agent: AgentKind;
  /** The same finding has the same key, so it is not suggested twice. */
  @Column('text', { unique: true }) key: string;
  @Column('text') title: string;
  @Column('text') summary: string;
  @Column('jsonb') body: Body;
  @Column('jsonb') action: Action;
  @Column('int', { nullable: true }) costCents: number | null;
  @OneOf(SUGGESTION_STATUSES, 'suggestion_status', { default: 'WAITING' }) status: SuggestionStatus;
  @Maybe() decideBy: Date | null;
  @Column('text', { nullable: true }) decidedBy: string | null;
  @Maybe() decidedAt: Date | null;
  @Column('text', { nullable: true }) reason: string | null;
  @Now() createdAt: Date;
}

/** Who did what. Rows are only ever added. */
@Entity('audit_log')
@Index(['target', 'at'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Now() at: Date;
  @Column('text') actor: string;
  @OneOf(AGENT_KIND_LIST, 'agent_kind', { nullable: true }) agent: AgentKind | null;
  /** The part of the app: patients, schedule, claims and so on. */
  @Column('text') area: string;
  @Column('text') action: string;
  @Column('text', { default: '' }) detail: string;
  /** Id of the patient, claim or other thing it is about. */
  @Column('text', { nullable: true }) target: string | null;
}
