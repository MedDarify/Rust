import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { Counter } from '../common/counter.js';
import { HOUR } from '../core/time.js';
import { CUSTOMERS, PRODUCTS } from '../demo/company.js';
import { customerId, listPrice, type Sample, sample } from '../demo/plan.js';
import { Customer, Invoice, Order, OrderLine, Payment, Product, Quote } from './entities.js';

/** The price list always, customers and their orders only for the sample company. */
@Injectable()
export class SeedService implements OnModuleInit {
  constructor(private readonly db: DataSource) {}

  async onModuleInit() {
    const s = process.env.DEMO_PASSWORD ? sample(new Date()) : null;
    await this.db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(1)');
      if (await tx.count(Product)) return;
      await tx.insert(Product, PRODUCTS.map((p) => ({ sku: p.sku, name: p.name, price: listPrice(p) })));
      if (s) await this.history(tx, s);
    });
  }

  private async history(tx: EntityManager, s: Sample) {
    const rows = async <T extends object>(entity: new () => T, list: Partial<T>[]) => {
      for (let i = 0; i < list.length; i += 500) await tx.insert(entity, list.slice(i, i + 500) as never);
    };
    const date = (t: number) => new Date(t);
    const day = (t: number) => date(t + 12 * HOUR).toISOString().slice(0, 10);
    await rows(Customer, CUSTOMERS.map(([name, contact, city, terms], i) => ({ id: customerId(i), name, contact, city, terms, email: `purchasing@${name.toLowerCase().replace(/[^a-z]+/g, '-')}.example` })));
    await rows(Order, s.orders.map((o) => ({ id: o.id, number: o.number, customerId: customerId(o.customer), status: o.shipped ? 'SHIPPED' : o.ready ? 'READY' : 'MAKING', createdAt: date(o.created), promised: day(o.promised), shippedAt: o.shipped ? date(o.shipped) : null, quoteId: o.quoteId })));
    await rows(OrderLine, s.orders.flatMap((o) => o.lines.map((l, position) => ({ id: l.id, orderId: o.id, position, sku: l.sku, name: l.name, qty: l.qty, price: l.price, workOrderId: l.workOrder.id, workOrder: l.workOrder.number, workStatus: l.workOrder.status === 'RELEASED' ? 'PLANNED' : l.workOrder.status }))));
    await rows(Quote, s.quotes.map((q) => ({ id: q.id, number: q.number, customerId: customerId(q.customer), status: q.status, createdAt: date(q.created), validUntil: day(q.validUntil), wanted: day(q.wanted), lines: q.lines.map(({ sku, name, qty, price }) => ({ sku, name, qty, price })), orderId: q.order?.id ?? null })));
    await rows(Invoice, s.invoices.map((i) => ({ id: i.id, number: i.number, orderId: i.order.id, customerId: customerId(i.order.customer), issuedAt: date(i.issued), due: day(i.due), amount: i.amount, paid: i.payments.reduce((t, p) => t + p.amount, 0) })));
    await rows(Payment, s.invoices.flatMap((i) => i.payments.map((p) => ({ id: p.id, invoiceId: i.id, amount: p.amount, method: p.method, at: date(p.at), actor: 'Osman Demir', key: p.id }))));
    await tx.insert(Counter, [
      { name: 'SO', value: 5000 + s.orders.length },
      { name: 'QT', value: 3000 + s.quotes.length },
      { name: 'INV', value: 7000 + s.invoices.length },
    ]);
    new Logger('Sample').log(`${s.orders.length} orders are ready`);
  }
}
