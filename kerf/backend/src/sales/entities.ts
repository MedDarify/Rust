import { Column, CreateDateColumn, Entity, Index, ManyToOne, OneToMany, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { Cents, Day, Moment } from '../common/database.js';

@Entity()
export class Customer {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) name: string;
  @Column({ type: 'text', default: '' }) contact: string;
  @Column({ type: 'text', default: '' }) email: string;
  @Column({ type: 'text', default: '' }) city: string;
  @Column({ type: 'int', default: 30 }) terms: number;
}

@Entity()
export class Product {
  @PrimaryColumn({ type: 'text' }) sku: string;
  @Column({ type: 'text' }) name: string;
  @Cents() price: number;
}

export type QuoteStatus = 'DRAFT' | 'SENT' | 'WON' | 'LOST' | 'EXPIRED';
export type NewLine = { sku: string; name: string; qty: number; price: number };
@Entity()
export class Quote {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) number: string;
  @Index() @Column({ type: 'uuid' }) customerId: string;
  @ManyToOne(() => Customer) customer: Customer;
  @Index() @Column({ type: 'text', default: 'DRAFT' }) status: QuoteStatus;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Day() validUntil: string;
  @Day() wanted: string;
  @Column({ type: 'jsonb' }) lines: NewLine[];
  @Column({ type: 'text', default: '' }) note: string;
  @Column({ type: 'uuid', nullable: true }) orderId: string | null;
}

export type OrderStatus = 'OPEN' | 'MAKING' | 'READY' | 'SHIPPED' | 'CANCELLED';
@Entity('sales_order')
export class Order {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) number: string;
  @Index() @Column({ type: 'uuid' }) customerId: string;
  @ManyToOne(() => Customer) customer: Customer;
  @Index() @Column({ type: 'text', default: 'OPEN' }) status: OrderStatus;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Day() promised: string;
  @Moment({ nullable: true }) shippedAt: Date | null;
  @Column({ type: 'uuid', nullable: true, unique: true }) quoteId: string | null;
  @OneToMany(() => OrderLine, (l) => l.order) lines: OrderLine[];
}

@Entity()
export class OrderLine {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) orderId: string;
  @ManyToOne(() => Order, (o) => o.lines, { onDelete: 'CASCADE' }) order: Order;
  @Column({ type: 'int' }) position: number;
  @Column({ type: 'text' }) sku: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'int' }) qty: number;
  @Cents() price: number;
  /** A note of what production said last. Production owns the work order itself. */
  @Column({ type: 'uuid', nullable: true }) workOrderId: string | null;
  @Column({ type: 'text', nullable: true }) workOrder: string | null;
  @Column({ type: 'text', nullable: true }) workStatus: string | null;
}

@Entity()
export class Invoice {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', unique: true }) number: string;
  @Column({ type: 'uuid', unique: true }) orderId: string;
  @ManyToOne(() => Order) order: Order;
  @Index() @Column({ type: 'uuid' }) customerId: string;
  @ManyToOne(() => Customer) customer: Customer;
  @Index() @Moment() issuedAt: Date;
  @Day() due: string;
  @Cents() amount: number;
  @Cents({ default: 0 }) paid: number;
  @OneToMany(() => Payment, (p) => p.invoice) payments: Payment[];
}

@Entity()
export class Payment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) invoiceId: string;
  @ManyToOne(() => Invoice, (i) => i.payments) invoice: Invoice;
  @Cents() amount: number;
  @Column({ type: 'text' }) method: 'TRANSFER' | 'CARD' | 'CHECK';
  @Moment() at: Date;
  @Column({ type: 'text' }) actor: string;
  @Column({ type: 'text', unique: true }) key: string;
}
