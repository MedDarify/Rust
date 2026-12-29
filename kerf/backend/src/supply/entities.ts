import { Column, CreateDateColumn, Entity, Index, ManyToOne, OneToMany, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { Amount, Cents, Day, Moment } from '../common/database.js';
import type { ItemKind } from '../demo/company.js';

@Entity()
export class Supplier {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) name: string;
  @Column({ type: 'text', default: '' }) contact: string;
  @Column({ type: 'text', default: '' }) email: string;
  @Column({ type: 'text', default: '' }) city: string;
  @Column({ type: 'int', default: 7 }) leadDays: number;
}

@Entity()
export class Item {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) sku: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text' }) kind: ItemKind;
  @Column({ type: 'text', default: 'pcs' }) unit: string;
  @Cents() cost: number;
  @Amount({ default: 0 }) onHand: number;
  /** Promised to work orders. */
  @Amount({ default: 0 }) reserved: number;
  /** In lots that are on hold. */
  @Amount({ default: 0 }) held: number;
  @Amount({ default: 0 }) reorderAt: number;
  @Amount({ default: 0 }) reorderQty: number;
  @Column({ type: 'text', default: '' }) bin: string;
  @Column({ type: 'uuid', nullable: true }) supplierId: string | null;
  @ManyToOne(() => Supplier) supplier: Supplier | null;
}

/** What one piece of a product is made of. */
@Entity()
export class BomLine {
  @PrimaryColumn({ type: 'uuid' }) productId: string;
  @PrimaryColumn({ type: 'uuid' }) itemId: string;
  @ManyToOne(() => Item) product: Item;
  @ManyToOne(() => Item) item: Item;
  @Amount() qty: number;
}

@Entity()
export class Lot {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) code: string;
  @Index() @Column({ type: 'uuid' }) itemId: string;
  @ManyToOne(() => Item) item: Item;
  @Amount() qty: number;
  @Amount() received: number;
  @Moment() receivedAt: Date;
  @Column({ type: 'text', default: 'OK' }) status: 'OK' | 'HOLD';
  @Column({ type: 'text' }) source: string;
}

export type MovementKind = 'RECEIVE' | 'ISSUE' | 'PRODUCE' | 'SHIP' | 'RETURN' | 'ADJUST';
@Entity()
@Index(['ref', 'kind'])
@Index(['itemId', 'at'])
export class Movement {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Moment() at: Date;
  @Column({ type: 'uuid' }) itemId: string;
  @ManyToOne(() => Item) item: Item;
  @Column({ type: 'text' }) kind: MovementKind;
  @Amount() qty: number;
  @Amount() balance: number;
  @Cents() cost: number;
  @Column({ type: 'text' }) ref: string;
  @Column({ type: 'text' }) actor: string;
}

@Entity()
export class Reservation {
  @PrimaryColumn({ type: 'text' }) ref: string;
  @PrimaryColumn({ type: 'uuid' }) itemId: string;
  @Amount() qty: number;
}

export type PurchaseStatus = 'DRAFT' | 'SENT' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';
@Entity()
export class PurchaseOrder {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) number: string;
  @Index() @Column({ type: 'uuid' }) supplierId: string;
  @ManyToOne(() => Supplier) supplier: Supplier;
  @Index() @Column({ type: 'text', default: 'DRAFT' }) status: PurchaseStatus;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Day() expected: string;
  @Moment({ nullable: true }) receivedAt: Date | null;
  @Column({ type: 'text' }) createdBy: string;
  @Column({ type: 'text', nullable: true, unique: true }) key: string | null;
  @OneToMany(() => PurchaseLine, (l) => l.purchaseOrder) lines: PurchaseLine[];
}

@Entity()
export class PurchaseLine {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) purchaseOrderId: string;
  @ManyToOne(() => PurchaseOrder, (p) => p.lines, { onDelete: 'CASCADE' }) purchaseOrder: PurchaseOrder;
  @Column({ type: 'uuid' }) itemId: string;
  @ManyToOne(() => Item) item: Item;
  @Amount() qty: number;
  @Amount({ default: 0 }) received: number;
  @Cents() price: number;
}
