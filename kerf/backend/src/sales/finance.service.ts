import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { call } from '../common/context.js';
import { log } from '../common/outbox.js';
import { missing, wrong } from '../common/problem.js';
import { daysAgo, today, zone } from '../common/zone.js';
import { AGES, ageOf, usd } from '../core/money.js';
import { addDays, DAY, weekday } from '../core/time.js';
import type { Id, Point, Range } from '../gen/kerf/common.js';
import type * as pb from '../gen/kerf/sales.js';
import { Invoice, OrderLine, Payment } from './entities.js';
import { showInvoice, showPayment } from './views.js';

@Injectable()
export class FinanceService {
  constructor(private readonly db: DataSource) {}

  async listInvoices({ status }: pb.InvoiceQuery): Promise<pb.InvoiceList> {
    const find = this.db.manager.createQueryBuilder(Invoice, 'i').innerJoinAndSelect('i.customer', 'c').innerJoinAndSelect('i.order', 'o').orderBy('i.issuedAt', 'DESC').take(100);
    if (status === 'OPEN') find.where('i.paid < i.amount').orderBy('i.due');
    else if (status === 'OVERDUE') find.where('i.paid < i.amount AND i.due < :today', { today: today() }).orderBy('i.due');
    else if (status === 'PAID') find.where('i.paid >= i.amount');
    const [sum] = (await this.db.query('SELECT coalesce(sum(amount - paid), 0) AS open, coalesce(sum(amount - paid) FILTER (WHERE due < $1), 0) AS overdue FROM invoice', [today()])) as { open: number; overdue: number }[];
    return { invoices: (await find.getMany()).map(showInvoice), ...sum };
  }
  async getInvoice({ id }: Id): Promise<pb.Invoice> {
    const invoice = await this.db.manager.findOne(Invoice, { where: { id }, relations: { customer: true, order: { lines: true }, payments: true } });
    if (!invoice) throw missing('invoice');
    return showInvoice(invoice);
  }
  async recordPayment({ invoiceId, amount, method, key }: pb.PaymentRequest): Promise<pb.Invoice> {
    await this.db.transaction(async (tx) => {
      const invoice = await tx.findOne(Invoice, { where: { id: invoiceId }, lock: { mode: 'pessimistic_write' } });
      if (!invoice) throw missing('invoice');
      if (await tx.existsBy(Payment, { key })) return;
      const left = invoice.amount - invoice.paid;
      if (left <= 0) throw wrong('This invoice is paid already.');
      if (amount > left) throw wrong(`Only ${usd(left)} is still open.`, 'amount');
      await tx.insert(Payment, { invoiceId, amount, method: method as Payment['method'], at: new Date(), actor: call().actor, key });
      await tx.update(Invoice, invoiceId, { paid: invoice.paid + amount });
      await log(tx, 'finance', `Recorded ${usd(amount)}`, `for ${invoice.number}${amount === left ? ', now paid in full' : ''}`, `invoices/${invoiceId}`);
    });
    return this.getInvoice({ id: invoiceId });
  }
  async listPayments(): Promise<pb.PaymentList> {
    const rows = await this.db.manager.find(Payment, { relations: { invoice: { customer: true } }, order: { at: 'DESC' }, take: 80 });
    return { payments: rows.map((p) => showPayment(p)) };
  }
  async getPrices({ ids }: pb.LineIds): Promise<pb.PriceList> {
    const lines = ids.length ? await this.db.manager.findBy(OrderLine, { id: In(ids) }) : [];
    return { prices: lines.map((l) => ({ id: l.id, total: l.qty * l.price })) };
  }

  /** Invoiced per day, from a day on. */
  private async revenue(from: string): Promise<Point[]> {
    return this.db.query(`SELECT to_char(issued_at AT TIME ZONE $1, 'YYYY-MM-DD') AS label, sum(amount) AS value FROM invoice WHERE (issued_at AT TIME ZONE $1)::date >= $2 GROUP BY 1 ORDER BY 1`, [zone(), from]) as Promise<Point[]>;
  }

  async getSummary(): Promise<pb.SalesSummary> {
    const [rows, [orders], [money], [quotes]] = (await Promise.all([
      this.revenue(daysAgo(59)),
      this.db.query(
        `SELECT count(DISTINCT o.id) AS open, count(DISTINCT o.id) FILTER (WHERE o.promised < $1) AS late, count(DISTINCT o.id) FILTER (WHERE o.status = 'READY') AS ready, coalesce(sum(l.qty * l.price), 0) AS backlog
         FROM sales_order o JOIN order_line l ON l.order_id = o.id WHERE o.status IN ('OPEN', 'MAKING', 'READY')`,
        [today()],
      ),
      this.db.query('SELECT coalesce(sum(amount - paid), 0) AS owed, coalesce(sum(amount - paid) FILTER (WHERE due < $1), 0) AS overdue FROM invoice', [today()]),
      this.db.query(`SELECT count(*) AS n FROM quote WHERE status = 'SENT' AND valid_until >= $1`, [today()]),
    ])) as [Point[], { open: number; late: number; ready: number; backlog: number }[], { owed: number; overdue: number }[], { n: number }[]];
    const month = Array.from({ length: 30 }, (_, i) => addDays(today(), i - 29));
    const sum = (list: Point[]) => list.reduce((t, p) => t + p.value, 0);
    return {
      shippedMonth: sum(rows.filter((r) => r.label >= month[0])), shippedBefore: sum(rows.filter((r) => r.label < month[0])), openOrders: orders.open, lateOrders: orders.late, readyOrders: orders.ready, backlog: orders.backlog, owed: money.owed, overdue: money.overdue, openQuotes: quotes.n,
      revenue: month.map((label) => ({ label, value: rows.find((r) => r.label === label)?.value ?? 0 })),
    };
  }

  async getAnalytics({ days }: Range): Promise<pb.SalesAnalytics> {
    const from = daysAgo(days - 1);
    const before = daysAgo(2 * days - 1);
    const [rows, customers, products, open, quotes] = (await Promise.all([
      this.revenue(before),
      this.db.query(`SELECT c.name AS label, sum(i.amount) AS value FROM invoice i JOIN customer c ON c.id = i.customer_id WHERE (i.issued_at AT TIME ZONE $1)::date >= $2 GROUP BY 1 ORDER BY 2 DESC`, [zone(), from]),
      this.db.query(`SELECT l.name AS label, sum(l.qty * l.price) AS value FROM invoice i JOIN order_line l ON l.order_id = i.order_id WHERE (i.issued_at AT TIME ZONE $1)::date >= $2 GROUP BY 1 ORDER BY 2 DESC`, [zone(), from]),
      this.db.query('SELECT due, amount - paid AS open FROM invoice WHERE paid < amount'),
      this.db.query(`SELECT CASE WHEN status = 'SENT' AND valid_until < $1 THEN 'EXPIRED' ELSE status END AS label, count(*) FILTER (WHERE created_at >= $2) AS value, count(*) FILTER (WHERE created_at < $2) AS before FROM quote WHERE created_at >= $3 GROUP BY 1`, [today(), from, before]),
    ])) as [Point[], Point[], Point[], { due: string; open: number }[], (Point & { before: number })[]];
    /** Days for a month, weeks for a quarter, months for a year. */
    const key = (day: string) => (days <= 31 ? day : days <= 120 ? addDays(day, -((weekday(day) + 6) % 7)) : `${day.slice(0, 7)}-01`);
    const labels = [...new Set(Array.from({ length: days }, (_, i) => key(addDays(from, i))))];
    const now = rows.filter((r) => r.label >= from);
    const sum = (list: Point[]) => list.reduce((t, p) => t + p.value, 0);
    const late = (due: string) => Math.round((Date.parse(today()) - Date.parse(due)) / DAY);
    const rate = (field: 'value' | 'before') => {
      const of = (...s: string[]) => quotes.filter((q) => s.includes(q.label)).reduce((t, q) => t + q[field], 0);
      const all = of('WON', 'LOST', 'EXPIRED');
      return all ? of('WON') / all : 0;
    };
    return {
      revenue: labels.map((label) => ({ label, value: sum(now.filter((r) => key(r.label) === label)) })),
      customers, products,
      ageing: AGES.map((label) => ({ label, value: open.filter((i) => ageOf(late(i.due)) === label).reduce((t, i) => t + i.open, 0) })),
      quotes: ['DRAFT', 'SENT', 'WON', 'LOST', 'EXPIRED'].map((label) => ({ label, value: quotes.find((q) => q.label === label)?.value ?? 0 })),
      revenueNow: sum(now), revenueBefore: sum(rows) - sum(now), winRate: rate('value'), winRateBefore: rate('before'),
    };
  }
}
