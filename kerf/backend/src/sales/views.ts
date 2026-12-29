import { iso, isoOr } from '../common/database.js';
import { today, zone } from '../common/zone.js';
import { invoiceStatus } from '../core/money.js';
import { dayOf } from '../core/time.js';
import type * as pb from '../gen/kerf/sales.js';
import type { Invoice, NewLine, Order, OrderLine, Payment, Quote } from './entities.js';

export const totalOf = (lines: readonly Pick<NewLine, 'qty' | 'price'>[]) => lines.reduce((t, l) => t + l.qty * l.price, 0);
const showLine = (l: OrderLine): pb.Line => ({ id: l.id, sku: l.sku, name: l.name, qty: l.qty, price: l.price, workOrderId: l.workOrderId, workOrder: l.workOrder, workStatus: l.workStatus });
const sorted = (lines: OrderLine[]) => [...lines].sort((a, b) => a.position - b.position);

export const showQuote = (q: Quote): pb.Quote => ({
  id: q.id, number: q.number, customerId: q.customerId, customer: q.customer.name, status: q.status === 'SENT' && q.validUntil < today() ? 'EXPIRED' : q.status, createdAt: iso(q.createdAt), validUntil: q.validUntil, wanted: q.wanted, note: q.note, orderId: q.orderId,
  total: totalOf(q.lines), lines: q.lines.map((l, i) => ({ id: String(i), ...l })),
});
/** Needs the customer and the lines. */
export const showOrder = (o: Order, invoiceId?: string | null): pb.Order => ({
  id: o.id, number: o.number, customerId: o.customerId, customer: o.customer.name, status: o.status, createdAt: iso(o.createdAt), promised: o.promised, shippedAt: isoOr(o.shippedAt), quoteId: o.quoteId, invoiceId,
  total: totalOf(o.lines), lines: sorted(o.lines).map(showLine), late: o.status === 'SHIPPED' ? Boolean(o.shippedAt && dayOf(o.shippedAt, zone()) > o.promised) : o.status !== 'CANCELLED' && o.promised < today(),
});
export const showPayment = (p: Payment, i: Invoice = p.invoice): pb.Payment => ({ id: p.id, invoiceId: i.id, invoice: i.number, customer: i.customer.name, amount: p.amount, method: p.method, at: iso(p.at), actor: p.actor });
/** Needs the customer and the order. Lines and payments are left out when they aren't loaded. */
export const showInvoice = (i: Invoice): pb.Invoice => ({
  id: i.id, number: i.number, orderId: i.orderId, order: i.order.number, customerId: i.customerId, customer: i.customer.name, issued: iso(i.issuedAt), due: i.due, amount: i.amount, paid: i.paid, status: invoiceStatus(i.amount, i.paid, i.due, today()),
  lines: sorted(i.order.lines ?? []).map(showLine), payments: (i.payments ?? []).map((p) => showPayment(p, i)).sort((a, b) => b.at.localeCompare(a.at)),
});
