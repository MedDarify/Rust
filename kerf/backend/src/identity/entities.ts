import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { Moment } from '../common/database.js';
import type { Role } from '../core/access.js';

@Entity()
export class Company {
  @PrimaryColumn({ type: 'int', default: 1 }) id: number;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text', default: '' }) city: string;
  @Column({ default: false }) sample: boolean;
}

// "user" is a word of its own in Postgres.
@Entity('person')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text', unique: true }) email: string;
  @Column({ type: 'text' }) role: Role;
  @Column({ type: 'text', default: '' }) title: string;
  @Column({ default: true }) active: boolean;
  @Column({ type: 'text' }) passwordHash: string;
  @Moment({ nullable: true }) lastSeen: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity()
export class Session {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) tokenHash: string;
  @Index() @Column({ type: 'uuid' }) userId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) user: User;
  @Column({ type: 'text' }) device: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Moment() lastUsed: Date;
  @Moment() expiresAt: Date;
}

@Entity()
export class Invite {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) email: string;
  @Column({ type: 'text' }) role: Role;
  @Column({ type: 'text', unique: true }) tokenHash: string;
  @Column({ type: 'text' }) invitedBy: string;
  @Moment() expiresAt: Date;
  @Moment({ nullable: true }) usedAt: Date | null;
}

@Entity()
export class Activity {
  /** The id of the message it came in, so the same one is never written twice. */
  @PrimaryColumn({ type: 'uuid' }) id: string;
  @Index() @Moment() at: Date;
  @Column({ type: 'text' }) actor: string;
  @Column({ type: 'text', nullable: true }) agent: string | null;
  @Column({ type: 'text' }) service: string;
  @Column({ type: 'text' }) area: string;
  @Column({ type: 'text' }) action: string;
  @Column({ type: 'text', default: '' }) detail: string;
  @Index() @Column({ type: 'text', nullable: true }) target: string | null;
}
