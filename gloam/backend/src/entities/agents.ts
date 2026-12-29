import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { AgentKind, NoticeView, RunState, RunStep, Schedule, UsageKind } from '../views.js';
import { Id, Maybe, Now, OneOf, To } from './columns.js';
import { User } from './people.js';
import { LibraryFile } from './work.js';

export const AGENT_KINDS = ['INBOX', 'REPORT', 'WATCH', 'TIDY', 'DIGEST', 'ASK'] as const;
export const RUN_STATES = ['RUNNING', 'WAITING', 'DONE', 'FAILED', 'STOPPED'] as const;
export const USAGE_KINDS = ['CHAT', 'AGENT', 'DOC', 'IMAGE', 'VOICE'] as const;
export const APPROVAL_KINDS = ['SEND_MAIL', 'DELETE_FILE', 'RENAME_FILE'] as const;

@Entity()
export class Agent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @OneOf(AGENT_KINDS, 'agent_kind') kind: AgentKind;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text', default: '' }) about: string;
  @Column({ type: 'text', default: '' }) instructions: string;
  @Column({ type: 'jsonb' }) schedule: Schedule;
  @Column({ type: 'boolean', default: true }) askFirst: boolean;
  @Column({ type: 'boolean', default: true }) active: boolean;
  @Maybe() nextRunAt: Date | null;
  /** The table it reads, for reports and watches. */
  @To(() => LibraryFile, 'file_id', { nullable: true }) file: LibraryFile | null;
  @Id({ nullable: true }) fileId: string | null;
  /** From how many percent under target a watch tells people. */
  @Column({ type: 'int', nullable: true }) threshold: number | null;
  @To(() => User, 'owner_id') owner: User;
  @Id() ownerId: string;
  @Now() createdAt: Date;
}

@Entity()
@Index(['agentId', 'startedAt'])
export class Run {
  @PrimaryGeneratedColumn('increment') id: number;
  @To(() => Agent, 'agent_id', { onDelete: 'CASCADE' }) agent: Agent;
  @Id() agentId: string;
  @OneOf(RUN_STATES, 'run_state', { default: 'RUNNING' }) state: RunState;
  @OneOf(['MANUAL', 'SCHEDULE'], 'run_trigger') trigger: 'MANUAL' | 'SCHEDULE';
  @Column({ type: 'text' }) by: string;
  @Column({ type: 'text', default: '' }) summary: string;
  @Column({ type: 'jsonb', default: [] }) steps: RunStep[];
  @Id({ nullable: true }) docId: string | null;
  @Now() startedAt: Date;
  @Maybe() endedAt: Date | null;
  /** Time it worked, without the time it waited for a person. */
  @Column({ type: 'int', default: 0 }) ms: number;
  @Column({ type: 'int', default: 0 }) credits: number;
}

export type Payload = { mailId?: string; to?: string; subject?: string; body?: string; fileId?: string; from?: string; name?: string };
/** Something an agent wants to do, and may not do alone. */
@Entity()
@Index(['state', 'at'])
export class Approval {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => Run, 'run_id', { onDelete: 'CASCADE' }) run: Run;
  @Column({ type: 'int' }) runId: number;
  @OneOf(APPROVAL_KINDS, 'approval_kind') kind: (typeof APPROVAL_KINDS)[number];
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'text', default: '' }) why: string;
  @Column({ type: 'jsonb' }) payload: Payload;
  @OneOf(['WAITING', 'APPROVED', 'SKIPPED'], 'approval_state', { default: 'WAITING' }) state: 'WAITING' | 'APPROVED' | 'SKIPPED';
  @Column({ type: 'text', nullable: true }) decidedBy: string | null;
  @Maybe() decidedAt: Date | null;
  @Now() at: Date;
}

@Entity()
@Index(['at'])
export class Usage {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => User, 'user_id', { onDelete: 'CASCADE' }) user: User;
  @Id() userId: string;
  @OneOf(USAGE_KINDS, 'usage_kind') kind: UsageKind;
  @Column({ type: 'text' }) model: string;
  @Column({ type: 'int' }) credits: number;
  /** The chat, agent or document it was for. */
  @Column({ type: 'text', nullable: true }) ref: string | null;
  @Now() at: Date;
}

@Entity()
@Index(['at'])
export class Audit {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) actor: string;
  @Column({ type: 'text' }) action: string;
  @Column({ type: 'text', default: '' }) detail: string;
  @Now() at: Date;
}

/** A line under the bell. Without a user it is for everyone. */
@Entity()
@Index(['at'])
export class Notice {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => User, 'user_id', { nullable: true, onDelete: 'CASCADE' }) user: User | null;
  @Id({ nullable: true }) userId: string | null;
  @OneOf(['ASK', 'DONE', 'FAILED', 'PEOPLE', 'CREDITS'], 'notice_kind') kind: NoticeView['kind'];
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'text', default: '' }) detail: string;
  @Column({ type: 'text' }) href: string;
  @Now() at: Date;
}
