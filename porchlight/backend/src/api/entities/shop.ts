import { Column, Entity, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import type { HelperId, Hours } from '../../shared/events.js';
import type { Alerts, Face, HelperSettings, Info, PlanId, Role, Rules } from '../../views.js';
import { At, Id, Maybe, Now, OneOf, To } from './columns.js';

export const ROLES = ['OWNER', 'STAFF'] as const;
export const PLANS = ['SOLO', 'SHOP', 'BUSY'] as const;

/** There is one shop in an installation. Its id is always 1. */
@Entity()
export class Shop {
  @PrimaryColumn({ type: 'int' }) id: number;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text' }) owner: string;
  @Column({ type: 'text' }) timezone: string;
  @Column({ type: 'text', default: '' }) phone: string;
  @Column({ type: 'text', default: '' }) website: string;
  @Column({ type: 'text', default: '' }) address: string;
  @Column({ type: 'text', default: '' }) about: string;
  /** Sunday first. Minutes since midnight, or null for a closed day. */
  @Column({ type: 'jsonb' }) hours: Hours;
  /** Sentences the helpers may use to suggest a new answer. */
  @Column({ type: 'jsonb', default: [] }) info: Info[];
  @Column({ type: 'jsonb' }) rules: Rules;
  @Column({ type: 'jsonb' }) alerts: Alerts;
  @OneOf(PLANS, 'plan_id', { default: 'SHOP' }) plan: PlanId;
  /** Everybody stops while this is set. */
  @Maybe() pausedAt: Date | null;
  @Column({ type: 'boolean', default: false }) sample: boolean;
  @Now() createdAt: Date;
}

@Entity('member')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text', unique: true }) email: string;
  @Column({ type: 'text' }) passwordHash: string;
  @OneOf(ROLES, 'role', { default: 'STAFF' }) role: Role;
  @Column({ type: 'text', default: '' }) job: string;
  @Column({ type: 'text', default: '' }) phone: string;
  @Column({ type: 'jsonb' }) face: Face;
  /** Whom the helpers ring first. */
  @Column({ type: 'int', default: 0 }) ring: number;
  @Column({ type: 'boolean', default: true }) active: boolean;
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

/** One of the six helpers. */
@Entity()
export class Helper {
  @PrimaryColumn({ type: 'text' }) id: HelperId;
  @Column({ type: 'boolean', default: true }) on: boolean;
  @Column({ type: 'jsonb' }) settings: HelperSettings;
}

@Entity()
export class Notice {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) kind: 'PERSON' | 'ANSWER' | 'VISIT' | 'TEAM';
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'text', default: '' }) detail: string;
  @Column({ type: 'text' }) href: string;
  @Now() at: Date;
}
