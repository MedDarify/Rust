import { Injectable, Logger } from '@nestjs/common';
import { Brackets, DataSource, In } from 'typeorm';
import { nextNumber } from '../common/counter.js';
import { log } from '../common/outbox.js';
import { Peers } from '../common/peers.js';
import { clash, isCallError, isDown, missing, wrong } from '../common/problem.js';
import { like, today } from '../common/zone.js';
import { usd } from '../core/money.js';
import { addDays } from '../core/time.js';
import type { Hits, Id, Text } from '../gen/kerf/common.js';
import type * as pb from '../gen/kerf/sales.js';
import { Customer, Invoice, Order, OrderLine, type OrderStatus, Product, Quote, type QuoteStatus } from './entities.js';
import { showInvoice, showOrder, showQuote, totalOf } from './views.js';

const PAGE = 25;
/** A few more are started than ordered, because some always fail. */
export const withSpares = (qty: number) => qty + Math.max(1, Math.ceil(qty * 0.05));

/** What an order is doing, from what its work orders are doing. */
export function progress(statuses: readonly (string | null)[]): OrderStatus {
  if (statuses.length && statuses.every((s) => s === 'DONE')) return 'READY';
  return statuses.some(Boolean) ? 'MAKING' : 'OPEN';
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger('Orders');
  constructor(
    private readonly db: DataSource,
    private readonly peers: Peers,
  ) {}

  private async totals(ids?: string[]) {
    return (await this.db.query(
      `SELECT c.id, (SELECT count(*) FROM sales_order o WHERE o.customer_id = c.id AND o.status IN ('OPEN', 'MAKING', 'READY')) AS open,
              (SELECT coalesce(sum(amount), 0) FROM invoice i WHERE i.customer_id = c.id AND i.issued_at > now() - interval '1 year') AS revenue,
              (SELECT coalesce(sum(amount - paid), 0) FROM invoice i WHERE i.customer_id = c.id) AS owed
       FROM customer c WHERE $1::uuid[] IS NULL OR c.id = ANY($1)`,
      [ids ?? null],
    )) as { id: string; open: number; revenue: number; owed: number }[];
  }
  private async showCustomers(rows: Customer[]): Promise<pb.Customer[]> {
    const totals = await this.totals(rows.map((c) => c.id));
    return rows.map((c) => {
      const t = totals.find((x) => x.id === c.id);
      return { ...c, openOrders: t?.open ?? 0, revenue: t?.revenue ?? 0, owed: t?.owed ?? 0 };
    });
  }
  async listCustomers(): Promise<pb.CustomerList> {
    return { customers: await this.showCustomers(await this.db.manager.find(Customer, { order: { name: 'ASC' } })) };
  }
  async getCustomer({ id }: Id): Promise<pb.CustomerDetail> {
    const m = this.db.manager;
    const customer = await m.findOneBy(Customer, { id });
    if (!customer) throw missing('customer');
    const [orders, quotes, invoices] = await Promise.all([
      m.find(Order, { where: { customerId: id }, relations: { customer: true, lines: true }, order: { createdAt: 'DESC' }, take: 15 }),
      m.find(Quote, { where: { customerId: id }, relations: { customer: true }, order: { createdAt: 'DESC' }, take: 10 }),
      m.find(Invoice, { where: { customerId: id }, relations: { customer: true, order: true }, order: { issuedAt: 'DESC' }, take: 15 }),
    ]);
    return { customer: (await this.showCustomers([customer]))[0], orders: orders.map((o) => showOrder(o)), quotes: quotes.map(showQuote), invoices: invoices.map(showInvoice) };
  }
  async saveCustomer(q: pb.Customer): Promise<pb.Customer> {
    const saved = await this.db.transaction(async (tx) => {
      const same = await tx.findOneBy(Customer, { name: q.name });
      if (same && same.id !== q.id) throw clash('There is a customer with this name already.', 'name');
      if (q.id && !(await tx.existsBy(Customer, { id: q.id }))) throw missing('customer');
      const made = await tx.save(tx.create(Customer, { ...(q.id && { id: q.id }), name: q.name, contact: q.contact, email: q.email, city: q.city, terms: q.terms }));
      await log(tx, 'sales', `${q.id ? 'Changed' : 'Added'} ${q.name}`, '', `customers/${made.id}`);
      return made;
    });
    return (await this.showCustomers([saved]))[0];
  }

  async listProducts(): Promise<pb.ProductList> {
    return { products: await this.db.manager.find(Product, { order: { sku: 'ASC' } }) };
  }
  async setPrice({ sku, price }: pb.Product): Promise<pb.Product> {
    return this.db.transaction(async (tx) => {
      const product = await tx.findOne(Product, { where: { sku }, lock: { mode: 'pessimistic_write' } });
      if (!product) throw missing('product');
      if (price <= 0) throw wrong('Enter a price above zero.', 'price');
      if (product.price !== price) {
        await tx.update(Product, sku, { price });
        await log(tx, 'sales', `Changed the price of ${sku}`, `${usd(product.price)} to ${usd(price)}`);
      }
      return { ...product, price };
    });
  }

  async listQuotes({ status }: pb.QuoteQuery): Promise<pb.QuoteList> {
    const find = this.db.manager.createQueryBuilder(Quote, 'q').innerJoinAndSelect('q.customer', 'c').orderBy('q.createdAt', 'DESC').take(80);
    if (status === 'OPEN') find.where(`q.status = 'DRAFT' OR (q.status = 'SENT' AND q.validUntil >= :today)`, { today: today() });
    else if (status === 'LOST') find.where(`q.status IN ('LOST', 'EXPIRED') OR (q.status = 'SENT' AND q.validUntil < :today)`, { today: today() });
    else if (status) find.where('q.status = :status', { status });
    return { quotes: (await find.getMany()).map(showQuote) };
  }
  async getQuote({ id }: Id): Promise<pb.Quote> {
    const quote = await this.db.manager.findOne(Quote, { where: { id }, relations: { customer: true } });
    if (!quote) throw missing('quote');
    return showQuote(quote);
  }
  async saveQuote(q: pb.SaveQuoteRequest): Promise<pb.Quote> {
    const id = await this.db.transaction(async (tx) => {
      if (!(await tx.existsBy(Customer, { id: q.customerId }))) throw wrong('Pick a customer.', 'customerId');
      if (q.validUntil < today()) throw wrong('Pick today or a later day.', 'validUntil');
      if (q.wanted < today()) throw wrong('Pick today or a later day.', 'wanted');
      const products = await tx.findBy(Product, { sku: In(q.lines.map((l) => l.sku)) });
      const lines = q.lines.map((l) => {
        const product = products.find((p) => p.sku === l.sku);
        if (!product) throw wrong('Pick a product from the list.', 'lines');
        return { sku: l.sku, name: product.name, qty: l.qty, price: l.price };
      });
      if (!lines.length) throw wrong('Add at least one product.', 'lines');
      const fields = { customerId: q.customerId, validUntil: q.validUntil, wanted: q.wanted, note: q.note, lines };
      if (q.id) {
        const { affected } = await tx.update(Quote, { id: q.id, status: 'DRAFT' }, fields);
        if (!affected) throw clash('Only a draft can be changed.');
        return q.id;
      }
      const made = await tx.save(tx.create(Quote, { ...fields, number: await nextNumber(tx, 'QT', 3001) }));
      await log(tx, 'sales', `Drafted ${made.number}`, usd(totalOf(lines)), `quotes/${made.id}`);
      return made.id;
    });
    return this.getQuote({ id });
  }

  async moveQuote({ id, action }: pb.MoveQuoteRequest): Promise<pb.Quote> {
    await this.db.transaction(async (tx) => {
      const quote = await tx.findOne(Quote, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!quote) throw missing('quote');
      const steps: Record<string, [from: QuoteStatus[], to: QuoteStatus, did: string]> = { SEND: [['DRAFT'], 'SENT', 'Sent'], WIN: [['SENT'], 'WON', 'Won'], LOSE: [['SENT'], 'LOST', 'Lost'] };
      const step = steps[action];
      if (!step) throw wrong('This cannot be done with a quote.');
      if (!step[0].includes(quote.status)) throw clash('This quote has moved on already. Reload to see it.');
      let orderId: string | null = null;
      if (action === 'WIN') {
        const order = await tx.save(tx.create(Order, { number: await nextNumber(tx, 'SO', 5001), customerId: quote.customerId, promised: quote.wanted < today() ? addDays(today(), 14) : quote.wanted, quoteId: id }));
        await tx.insert(OrderLine, quote.lines.map((l, position) => ({ ...l, orderId: order.id, position })));
        orderId = order.id;
        await log(tx, 'sales', `Created ${order.number}`, `from ${quote.number}, ${usd(totalOf(quote.lines))}`, `orders/${order.id}`);
      }
      await tx.update(Quote, id, { status: step[1], orderId });
      await log(tx, 'sales', `${step[2]} ${quote.number}`, usd(totalOf(quote.lines)), `quotes/${id}`);
    });
    return this.getQuote({ id });
  }

  async listOrders({ q, status, page }: pb.OrderQuery): Promise<pb.OrderPage> {
    const find = this.db.manager.createQueryBuilder(Order, 'o').innerJoinAndSelect('o.customer', 'c').innerJoinAndSelect('o.lines', 'l').orderBy('o.createdAt', 'DESC').take(PAGE).skip(page * PAGE);
    if (status === 'ACTIVE') find.andWhere(`o.status IN ('OPEN', 'MAKING', 'READY')`);
    else if (status) find.andWhere('o.status = :status', { status });
    if (q) find.andWhere(new Brackets((b) => b.where('o.number ILIKE :q', { q: like(q) }).orWhere('c.name ILIKE :q')));
    const [rows, total] = await find.getManyAndCount();
    return { orders: rows.map((o) => showOrder(o)), total };
  }
  async getOrder({ id }: Id): Promise<pb.Order> {
    const order = await this.db.manager.findOne(Order, { where: { id }, relations: { customer: true, lines: true } });
    if (!order) throw missing('order');
    const invoice = await this.db.manager.findOneBy(Invoice, { orderId: id });
    return showOrder(order, invoice?.id);
  }

  async planOrder({ id }: Id): Promise<pb.Order> {
    const order = await this.getOrder({ id });
    if (!['OPEN', 'MAKING'].includes(order.status)) throw clash('This order needs no more work orders.');
    const open = order.lines.filter((l) => !l.workOrderId);
    if (!open.length) throw clash('Every line has its work order already.');
    const early = addDays(order.promised, -2);
    // The line id is the key: production gives back the same work order when we have to ask again.
    for (const l of open) {
      const w = await this.peers.production.createWorkOrder({ sku: l.sku, qty: withSpares(l.qty), due: early < today() ? today() : early, priority: order.late ? 'HIGH' : 'NORMAL', customer: order.customer, orderId: order.id, orderNumber: order.number, lineId: l.id });
      await this.noteWorkOrder({ lineId: l.id, workOrderId: w.id, number: w.number, status: w.status });
    }
    return this.getOrder({ id });
  }

  async noteWorkOrder({ lineId, workOrderId, number, status }: pb.WorkOrderNote) {
    await this.db.transaction(async (tx) => {
      const line = await tx.findOneBy(OrderLine, { id: lineId });
      if (!line) return;
      const order = await tx.findOne(Order, { where: { id: line.orderId }, lock: { mode: 'pessimistic_write' } });
      if (!order || ['SHIPPED', 'CANCELLED'].includes(order.status)) return;
      // Messages come at least once and may come late: "planned" never overwrites what came after it.
      const now = await tx.findOneByOrFail(OrderLine, { id: lineId });
      if (now.workOrderId === workOrderId && status === 'PLANNED' && now.workStatus) return;
      if (status === 'CANCELLED' && now.workOrderId !== workOrderId) return;
      await tx.update(OrderLine, lineId, status === 'CANCELLED' ? { workOrderId: null, workOrder: null, workStatus: null } : { workOrderId, workOrder: number, workStatus: status });
      const lines = await tx.findBy(OrderLine, { orderId: order.id });
      const next = progress(lines.map((l) => l.workStatus));
      if (next === order.status) return;
      await tx.update(Order, order.id, { status: next });
      if (next === 'READY') await log(tx, 'sales', `${order.number} is ready to ship`, '', `orders/${order.id}`);
    });
    return {};
  }

  /** Two services have to agree, so this goes step by step and takes the first step back when the second fails. */
  async shipOrder({ id }: Id): Promise<pb.Order> {
    const order = await this.getOrder({ id });
    if (order.status !== 'READY') throw clash(order.status === 'SHIPPED' ? 'This order was shipped already.' : 'The parts are not finished yet.');
    try {
      await this.peers.supply.ship({ ref: order.number, lines: order.lines.map((l) => ({ sku: l.sku, qty: l.qty })) });
      await this.db.transaction(async (tx) => {
        const row = await tx.findOne(Order, { where: { id }, lock: { mode: 'pessimistic_write' } });
        if (row?.status === 'SHIPPED') return;
        if (row?.status !== 'READY') throw clash('This order changed in the meantime. Reload to see it.');
        const customer = await tx.findOneByOrFail(Customer, { id: order.customerId });
        const now = new Date();
        const invoice = await tx.save(tx.create(Invoice, { number: await nextNumber(tx, 'INV', 7001), orderId: id, customerId: customer.id, issuedAt: now, due: addDays(today(), customer.terms), amount: order.total }));
        await tx.update(Order, id, { status: 'SHIPPED', shippedAt: now });
        await log(tx, 'sales', `Shipped ${order.number}`, order.customer, `orders/${id}`);
        await log(tx, 'finance', `Wrote ${invoice.number}`, `${usd(order.total)} for ${order.customer}`, `invoices/${invoice.id}`);
      });
    } catch (error) {
      // "Not enough pieces" means nothing left the shelf. After anything else we put it back.
      if (!isCallError(error) || isDown(error)) await this.peers.supply.unship({ ref: order.number }).catch((e: unknown) => this.logger.error(`Could not put ${order.number} back: ${String(e)}`));
      throw error;
    }
    return this.getOrder({ id });
  }

  async cancelOrder({ id }: Id): Promise<pb.Order> {
    await this.db.transaction(async (tx) => {
      const order = await tx.findOne(Order, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw missing('order');
      if (order.status !== 'OPEN') throw clash('Production is working on this order. Cancel its work orders first.');
      await tx.update(Order, id, { status: 'CANCELLED' });
      await log(tx, 'sales', `Cancelled ${order.number}`, '', `orders/${id}`);
    });
    return this.getOrder({ id });
  }

  async search({ text }: Text): Promise<Hits> {
    const q = like(text);
    const m = this.db.manager;
    const [customers, orders, invoices] = await Promise.all([
      m.createQueryBuilder(Customer, 'c').where('c.name ILIKE :q', { q }).take(4).getMany(),
      m.createQueryBuilder(Order, 'o').innerJoinAndSelect('o.customer', 'c').where('o.number ILIKE :q OR c.name ILIKE :q', { q }).orderBy('o.createdAt', 'DESC').take(4).getMany(),
      m.createQueryBuilder(Invoice, 'i').innerJoinAndSelect('i.customer', 'c').where('i.number ILIKE :q', { q }).take(3).getMany(),
    ]);
    return {
      hits: [
        ...customers.map((c) => ({ kind: 'customer', id: c.id, title: c.name, note: c.city })),
        ...orders.map((o) => ({ kind: 'order', id: o.id, title: `${o.number} ${o.customer.name}`, note: o.status.toLowerCase() })),
        ...invoices.map((i) => ({ kind: 'invoice', id: i.id, title: `${i.number} ${i.customer.name}`, note: usd(i.amount) })),
      ],
    };
  }
}
