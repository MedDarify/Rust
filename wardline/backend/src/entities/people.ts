import { Column, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { At, Id, Maybe, Now, OneOf, To } from './columns.js';
import { ROLES, type Role } from './enums.js';

/** One row: the health network this installation belongs to. */
@Entity('network')
export class Network {
  @PrimaryColumn('int') id: number;
  @Column('text') name: string;
  @Column('text') timezone: string;
  @Column('boolean', { default: false }) demo: boolean;
  @Now() createdAt: Date;
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('text') name: string;
  @Column('text', { unique: true }) email: string;
  @Column('text') passwordHash: string;
  @OneOf(ROLES, 'role') role: Role;
  @Column('boolean', { default: true }) active: boolean;
  /** Notifications before this moment count as read. */
  @Now() bellSeenAt: Date;
  @Now() createdAt: Date;
}

@Entity('sessions')
export class Session {
  @PrimaryColumn('text') tokenHash: string;
  @Index() @Id() userId: string;
  @To(() => User, 'user_id', { onDelete: 'CASCADE' }) user: User;
  @Now() lastUsed: Date;
  @At() expiresAt: Date;
}

@Entity('invites')
export class Invite {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('text') email: string;
  @OneOf(ROLES, 'role') role: Role;
  @Column('text', { unique: true }) tokenHash: string;
  @Id() invitedById: string;
  @To(() => User, 'invited_by_id', { onDelete: 'CASCADE' }) invitedBy: User;
  @At() expiresAt: Date;
  @Maybe() usedAt: Date | null;
  @Now() createdAt: Date;
}
