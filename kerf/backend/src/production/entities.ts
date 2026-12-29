import { Column, CreateDateColumn, Entity, Index, ManyToOne, OneToMany, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { Amount, Cents, Day, Moment } from '../common/database.js';
import type { Money } from '../core/cost.js';
import type { Kind } from '../demo/company.js';

export type CenterState = 'RUNNING' | 'SETUP' | 'IDLE' | 'DOWN';
export type OrderStatus = 'PLANNED' | 'RELEASED' | 'RUNNING' | 'HOLD' | 'DONE' | 'CANCELLED';
export type OpStatus = 'WAITING' | 'READY' | 'RUNNING' | 'DONE';
export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'RUSH';

@Entity()
export class WorkCenter {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) code: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text' }) kind: Kind;
  @Column({ type: 'text', default: 'IDLE' }) state: CenterState;
  @Moment() stateSince: Date;
  @Column({ type: 'text', nullable: true }) stateNote: string | null;
  @Cents() hourlyRate: number;
  @Column({ type: 'int', default: 1440 }) capacityMinutes: number;
  @Amount() x: number;
  @Amount() y: number;
  @Column({ type: 'int' }) position: number;
}

/** How a product is made, and what is measured on it. */
@Entity()
export class Routing {
  @PrimaryColumn({ type: 'text' }) sku: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'jsonb' }) steps: { name: string; kind: Kind; setup: number; run: number }[];
  @Column({ type: 'jsonb' }) measures: { name: string; nominal: number; tolerance: number; unit: string }[];
}

@Entity()
export class WorkOrder {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) number: string;
  @Column({ type: 'text' }) sku: string;
  @Column({ type: 'text' }) itemName: string;
  @Column({ type: 'int' }) qty: number;
  @Column({ type: 'int', default: 0 }) good: number;
  @Column({ type: 'int', default: 0 }) scrap: number;
  @Index() @Column({ type: 'text', default: 'PLANNED' }) status: OrderStatus;
  @Column({ type: 'text', default: 'NORMAL' }) priority: Priority;
  @Day() due: string;
  @Column({ type: 'text', default: '' }) customer: string;
  @Column({ type: 'uuid', nullable: true }) orderId: string | null;
  @Column({ type: 'text', nullable: true }) orderNumber: string | null;
  @Column({ type: 'uuid', nullable: true, unique: true }) lineId: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Moment({ nullable: true }) startedAt: Date | null;
  @Index() @Moment({ nullable: true }) finishedAt: Date | null;
  @Column({ type: 'text', nullable: true }) holdReason: string | null;
  @Column({ type: 'jsonb' }) estimate: Money;
  /** What the material really cost. The supply service says so when it hands it out. */
  @Cents({ default: 0 }) material: number;
  @OneToMany(() => Operation, (o) => o.workOrder) operations: Operation[];
}

@Entity()
@Index(['centerId', 'status'])
export class Operation {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) workOrderId: string;
  @ManyToOne(() => WorkOrder, (w) => w.operations, { onDelete: 'CASCADE' }) workOrder: WorkOrder;
  @Column({ type: 'int' }) seq: number;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'uuid' }) centerId: string;
  @ManyToOne(() => WorkCenter) center: WorkCenter;
  @Column({ type: 'text', default: 'WAITING' }) status: OpStatus;
  @Column({ type: 'int' }) qty: number;
  @Column({ type: 'int', default: 0 }) good: number;
  @Column({ type: 'int', default: 0 }) scrap: number;
  @Amount() setupMinutes: number;
  @Amount() runMinutes: number;
  @Index() @Moment() plannedStart: Date;
  @Moment() plannedEnd: Date;
  @Moment({ nullable: true }) startedAt: Date | null;
  @Moment({ nullable: true }) finishedAt: Date | null;
  /** Up to here the time is already counted in the shift log. */
  @Moment({ nullable: true }) loggedAt: Date | null;
  @Column({ type: 'text', nullable: true }) operator: string | null;
}

@Entity()
export class Downtime {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) centerId: string;
  @Column({ type: 'text' }) reason: string;
  @Column({ type: 'timestamptz', name: 'began_at' }) from: Date;
  @Column({ type: 'timestamptz', name: 'ended_at', nullable: true }) to: Date | null;
}

/** Minutes and parts per machine and day. The OEE comes from here. */
@Entity()
export class ShiftLog {
  @PrimaryColumn({ type: 'date' }) day: string;
  @PrimaryColumn({ type: 'uuid' }) centerId: string;
  @Amount({ default: 0 }) run: number;
  @Amount({ default: 0 }) down: number;
  @Amount({ default: 0 }) setup: number;
  @Amount({ default: 0 }) ideal: number;
  @Amount({ default: 0 }) good: number;
  @Amount({ default: 0 }) scrap: number;
}

export type Measured = { name: string; nominal: number; tolerance: number; unit: string; value?: number | null };
@Entity()
export class Inspection {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) number: string;
  @Index() @Column({ type: 'uuid' }) workOrderId: string;
  @ManyToOne(() => WorkOrder, { onDelete: 'CASCADE' }) workOrder: WorkOrder;
  @Column({ type: 'text' }) kind: 'FIRST_ARTICLE' | 'IN_PROCESS' | 'FINAL';
  @Index() @Column({ type: 'text', default: 'PENDING' }) status: 'PENDING' | 'PASSED' | 'FAILED';
  @Column({ type: 'jsonb' }) measures: Measured[];
  @Column({ type: 'text', nullable: true }) inspector: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Moment({ nullable: true }) doneAt: Date | null;
}

export type Disposition = 'REWORK' | 'SCRAP' | 'USE_AS_IS' | 'RETURN';
/** A nonconformance report: parts that are not as they should be. */
@Entity()
export class Ncr {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) number: string;
  @Index() @Column({ type: 'uuid' }) workOrderId: string;
  @ManyToOne(() => WorkOrder, { onDelete: 'CASCADE' }) workOrder: WorkOrder;
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'text', default: '' }) detail: string;
  @Column({ type: 'int' }) qty: number;
  @Column({ type: 'text' }) severity: 'MINOR' | 'MAJOR';
  @Index() @Column({ type: 'text', default: 'OPEN' }) status: 'OPEN' | 'CLOSED';
  @Column({ type: 'text', nullable: true }) disposition: Disposition | null;
  @Column({ type: 'text' }) openedBy: string;
  @CreateDateColumn({ type: 'timestamptz' }) openedAt: Date;
  @Moment({ nullable: true }) closedAt: Date | null;
}

@Entity()
export class Ticket {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) number: string;
  @Column({ type: 'uuid' }) centerId: string;
  @ManyToOne(() => WorkCenter) center: WorkCenter;
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'text', default: '' }) detail: string;
  @Column({ type: 'text' }) severity: 'LOW' | 'NORMAL' | 'HIGH';
  @Index() @Column({ type: 'text', default: 'OPEN' }) status: 'OPEN' | 'STARTED' | 'DONE';
  @Column({ type: 'text' }) openedBy: string;
  @CreateDateColumn({ type: 'timestamptz' }) openedAt: Date;
  @Moment({ nullable: true }) closedAt: Date | null;
  @Column({ type: 'text', nullable: true, unique: true }) key: string | null;
}
