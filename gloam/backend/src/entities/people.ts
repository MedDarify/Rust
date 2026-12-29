import { Column, Entity, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import type { PlanId, Prefs, Role } from '../views.js';
import { At, Id, Maybe, Now, OneOf, To } from './columns.js';

export const ROLES = ['ADMIN', 'MEMBER'] as const;
export const PLAN_IDS = ['FREE', 'PLUS', 'TEAM'] as const;

/** There is one workspace in an installation. Its id is always 1. */
@Entity()
export class Workspace {
  @PrimaryColumn({ type: 'int' }) id: number;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text' }) timezone: string;
  /** Filled with made-up people and files, to look around. */
  @Column({ type: 'boolean', default: false }) sample: boolean;
  @OneOf(PLAN_IDS, 'plan_id', { default: 'FREE' }) plan: PlanId;
  @Now() createdAt: Date;
}

@Entity('person')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text', unique: true }) email: string;
  @Column({ type: 'text' }) passwordHash: string;
  @OneOf(ROLES, 'role', { default: 'MEMBER' }) role: Role;
  @Column({ type: 'boolean', default: true }) active: boolean;
  /** Only what the person changed. The rest comes from the defaults. */
  @Column({ type: 'jsonb', default: {} }) prefs: Partial<Prefs>;
  @Now() bellSeenAt: Date;
  @Now() createdAt: Date;
}

@Entity()
export class Session {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) tokenHash: string;
  @To(() => User, 'user_id', { onDelete: 'CASCADE' }) user: User;
  @Id() userId: string;
  @Column({ type: 'text', default: '' }) device: string;
  @Now() lastUsed: Date;
  @At() expiresAt: Date;
}

@Entity()
export class Invite {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) email: string;
  @OneOf(ROLES, 'role', { default: 'MEMBER' }) role: Role;
  @Column({ type: 'text', unique: true }) tokenHash: string;
  @To(() => User, 'invited_by_id') invitedBy: User;
  @Id() invitedById: string;
  @At() expiresAt: Date;
  @Maybe() usedAt: Date | null;
}

/** A sentence a person asked to keep in mind. */
@Entity()
export class Memory {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => User, 'user_id', { onDelete: 'CASCADE' }) user: User;
  @Id() userId: string;
  @Column({ type: 'text' }) text: string;
  @Now() at: Date;
}
