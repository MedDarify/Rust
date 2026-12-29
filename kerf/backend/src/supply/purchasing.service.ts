import { Injectable } from '@nestjs/common';
import { Brackets, DataSource, In } from 'typeorm';
import { call } from '../common/context.js';
import { nextNumber } from '../common/counter.js';
import { log } from '../common/outbox.js';
import { clash, missing, wrong } from '../common/problem.js';
import { bucket, daysAgo, like, today, zone } from '../common/zone.js';
import { round } from '../core/stock.js';
import { addDays, at, DAY, dayOf, weekday } from '../core/time.js';
import type { ItemKind } from '../demo/company.js';
import type { Id, Range } from '../gen/kerf/common.js';
import type * as pb from '../gen/kerf/supply.js';
import { Item, PurchaseLine, PurchaseOrder, type PurchaseStatus, Supplier } from './entities.js';
import { StockService } from './stock.service.js';
import { showPurchase } from './views.js';

const FULL = { supplier: true, lines: { item: true } } as const;
const target = (id: string) => `purchase-orders/${id}`;
const orderTotal = (p: PurchaseOrder) => p.lines.reduce((t, l) => t + Math.round(l.qty * l.price), 0);

@Injectable()
export class PurchasingService {
  constructor(
    private readonly db: DataSource,
    private readonly stock: StockService,
  ) {}

  private async score(ids?: string[]) {
    return (await this.db.query(
      `SELECT p.supplier_id AS id, count(*) FILTER (WHERE status IN ('SENT', 'PARTIAL')) AS open,
              coalesce(avg(CASE WHEN (received_at AT TIME ZONE $1)::date <= expected THEN 1 ELSE 0 END) FILTER (WHERE status = 'RECEIVED'), 0) AS on_time,
              coalesce(sum(t.total) FILTER (WHERE status IN ('SENT', 'PARTIAL', 'RECEIVED') AND created_at > now() - interval '1 year'), 0) AS spent
       FROM purchase_order p JOIN (SELECT purchase_order_id, sum(qty * price) AS total FROM purchase_line GROUP BY 1) t ON t.purchase_order_id = p.id
       WHERE $2::uuid[] IS NULL OR supplier_id = ANY($2) GROUP BY 1`,
      [zone(), ids ?? null],
    )) as { id: string; open: number; on_time: number; spent: number }[];
  }
  private async showSuppliers(suppliers: Supplier[]): Promise<pb.Supplier[]> {
    const scores = await this.score(suppliers.map((s) => s.id));
    return suppliers.map((s) => {
      const k = scores.find((x) => x.id === s.id);
      return { ...s, onTime: Number(k?.on_time ?? 0), openOrders: k?.open ?? 0, spent: Math.round(k?.spent ?? 0) };
    });
  }
  async listSuppliers(): Promise<pb.SupplierList> {
    return { suppliers: await this.showSuppliers(await this.db.manager.find(Supplier, { order: { name: 'ASC' } })) };
  }
  async getSupplier({ id }: Id): Promise<pb.SupplierDetail> {
    const s = await this.db.manager.findOneBy(Supplier, { id });
    if (!s) throw missing('supplier');
    const [items, orders] = await Promise.all([
      this.db.manager.find(Item, { where: { supplierId: id }, relations: { supplier: true }, order: { name: 'ASC' } }),
      this.db.manager.find(PurchaseOrder, { where: { supplierId: id }, relations: FULL, order: { createdAt: 'DESC' }, take: 25 }),
    ]);
    return { supplier: (await this.showSuppliers([s]))[0], items: await this.stock.view(items), orders: orders.map(showPurchase) };
  }
  async saveSupplier(q: pb.Supplier): Promise<pb.Supplier> {
    const fields = { name: q.name, contact: q.contact, email: q.email, city: q.city, leadDays: q.leadDays };
    const saved = await this.db.transaction(async (tx) => {
      const same = await tx.findOneBy(Supplier, { name: q.name });
      if (same && same.id !== q.id) throw clash('There is a supplier with this name already.', 'name');
      if (q.id && !(await tx.existsBy(Supplier, { id: q.id }))) throw missing('supplier');
      const made = await tx.save(tx.create(Supplier, { ...fields, ...(q.id && { id: q.id }) }));
      await log(tx, 'purchasing', `${q.id ? 'Changed' : 'Added'} ${q.name}`, '', `suppliers/${made.id}`);
      return made;
    });
    return (await this.showSuppliers([saved]))[0];
  }

  async listPurchaseOrders({ status, q }: pb.PurchaseOrderQuery): Promise<pb.PurchaseOrderList> {
    const find = this.db.manager.createQueryBuilder(PurchaseOrder, 'p').innerJoinAndSelect('p.supplier', 's').innerJoinAndSelect('p.lines', 'l').innerJoinAndSelect('l.item', 'i').orderBy('p.createdAt', 'DESC').take(80);
    if (status === 'OPEN') find.andWhere(`p.status IN ('DRAFT', 'SENT', 'PARTIAL')`);
    else if (status) find.andWhere('p.status = :status', { status });
    if (q) find.andWhere(new Brackets((b) => b.where('p.number ILIKE :q', { q: like(q) }).orWhere('s.name ILIKE :q')));
    return { orders: (await find.getMany()).map(showPurchase) };
  }
  async getPurchaseOrder({ id }: Id): Promise<pb.PurchaseOrder> {
    const p = await this.db.manager.findOne(PurchaseOrder, { where: { id }, relations: FULL });
    if (!p) throw missing('purchase order');
    return showPurchase(p);
  }

  async createPurchaseOrder({ supplierId, lines, send, key }: pb.CreatePurchaseOrderRequest): Promise<pb.PurchaseOrder> {
    if (key) {
      const same = await this.db.manager.findOneBy(PurchaseOrder, { key });
      if (same) return this.getPurchaseOrder(same);
    }
    const id = await this.db.transaction(async (tx) => {
      const supplier = await tx.findOneBy(Supplier, { id: supplierId });
      if (!supplier) throw wrong('Pick a supplier.', 'supplierId');
      if (new Set(lines.map((l) => l.itemId)).size !== lines.length) throw wrong('An item is on the order twice. Put the amounts together.', 'lines');
      const items = await tx.findBy(Item, { id: In(lines.map((l) => l.itemId)) });
      if (!lines.length || items.length !== lines.length) throw wrong('Add at least one item.', 'lines');
      const made = await tx.save(tx.create(PurchaseOrder, { number: await nextNumber(tx, 'PO', 1001), supplierId, status: send ? 'SENT' : 'DRAFT', expected: addDays(today(), supplier.leadDays), createdBy: call().actor, key: key ?? null }));
      await tx.insert(PurchaseLine, lines.map((l) => ({ purchaseOrderId: made.id, itemId: l.itemId, qty: l.qty, price: items.find((i) => i.id === l.itemId)?.cost ?? 0 })));
      await log(tx, 'purchasing', `${send ? 'Sent' : 'Drafted'} ${made.number}`, `${supplier.name}, ${lines.length} ${lines.length === 1 ? 'item' : 'items'}`, target(made.id));
      return made.id;
    });
    return this.getPurchaseOrder({ id });
  }

  async movePurchaseOrder({ id, action }: pb.MovePurchaseOrderRequest): Promise<pb.PurchaseOrder> {
    await this.db.transaction(async (tx) => {
      const p = await tx.findOne(PurchaseOrder, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!p) throw missing('purchase order');
      const next: PurchaseStatus | null = action === 'SEND' && p.status === 'DRAFT' ? 'SENT' : action === 'CANCEL' && ['DRAFT', 'SENT'].includes(p.status) ? 'CANCELLED' : null;
      if (!next) throw clash(action === 'SEND' ? 'This order was sent already.' : 'Goods have arrived for this order, so it can not be cancelled.');
      const supplier = await tx.findOneByOrFail(Supplier, { id: p.supplierId });
      await tx.update(PurchaseOrder, id, { status: next, ...(next === 'SENT' && { expected: addDays(today(), supplier.leadDays) }) });
      await log(tx, 'purchasing', `${next === 'SENT' ? 'Sent' : 'Cancelled'} ${p.number}`, supplier.name, target(id));
    });
    return this.getPurchaseOrder({ id });
  }

  async receivePurchaseOrder({ id, lines }: pb.ReceiveRequest): Promise<pb.PurchaseOrder> {
    await this.db.transaction(async (tx) => {
      const p = await tx.findOne(PurchaseOrder, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!p) throw missing('purchase order');
      if (!['SENT', 'PARTIAL'].includes(p.status)) throw clash('Nothing is expected for this order.');
      const all = await tx.findBy(PurchaseLine, { purchaseOrderId: id });
      const coming = lines.filter((l) => l.qty > 0);
      if (!coming.length) throw wrong('Enter what arrived.', 'lines');
      const items = await this.stock.lock(tx, all.map((l) => l.itemId));
      for (const c of coming) {
        const line = all.find((l) => l.id === c.lineId);
        const item = line && items.get(line.itemId);
        if (!line || !item) throw missing('order line');
        if (round(line.received + c.qty) > line.qty) throw wrong(`${item.name}: only ${round(line.qty - line.received)} ${item.unit} are still expected.`, 'lines');
        line.received = round(line.received + c.qty);
        await tx.update(PurchaseLine, line.id, { received: line.received });
        await this.stock.move(tx, item, 'RECEIVE', c.qty, p.number);
      }
      const done = all.every((l) => l.received >= l.qty);
      await tx.update(PurchaseOrder, id, { status: done ? 'RECEIVED' : 'PARTIAL', receivedAt: done ? new Date() : null });
      await log(tx, 'purchasing', `Received ${done ? 'all' : 'a part'} of ${p.number}`, `${coming.length} ${coming.length === 1 ? 'lot' : 'lots'} went on the shelf`, target(id));
    });
    return this.getPurchaseOrder({ id });
  }

  async getSummary(): Promise<pb.SupplySummary> {
    const { items, value } = await this.stock.listItems({ q: '', kind: '', level: 'LOW', page: 0 });
    const [n] = (await this.db.query(`SELECT count(*) AS open, count(*) FILTER (WHERE expected < $1) AS late FROM purchase_order WHERE status IN ('SENT', 'PARTIAL')`, [today()])) as { open: number; late: number }[];
    return { value, low: items.length, out: items.filter((i) => i.level === 'OUT').length, openPurchaseOrders: n.open, latePurchaseOrders: n.late, shortest: items.sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999)).slice(0, 5) };
  }

  async getAnalytics({ days }: Range): Promise<pb.SupplyAnalytics> {
    const from = daysAgo(days - 1);
    const m = this.db.manager;
    const [items, movements, orders, suppliers] = await Promise.all([
      m.find(Item),
      this.stock.since(from),
      m.createQueryBuilder(PurchaseOrder, 'p').innerJoinAndSelect('p.lines', 'l').where(`p.createdAt >= :from AND p.status NOT IN ('DRAFT', 'CANCELLED')`, { from: at(from, 0, zone()) }).getMany(),
      m.find(Supplier, { order: { name: 'ASC' } }),
    ]);
    const byId = new Map(items.map((i) => [i.id, i]));
    const value: Record<ItemKind, number> = { RAW: 0, PART: 0, CONSUMABLE: 0, FINISHED: 0 };
    for (const i of items) value[i.kind] += i.onHand * i.cost;
    const now = Object.values(value).reduce((a, b) => a + b, 0);
    // Backwards from today, taking each movement out again.
    const points: pb.StockValue[] = [];
    let next = 0;
    let sum = 0;
    for (let d = 0; d < days; d++) {
      const day = addDays(today(), -d);
      while (next < movements.length && dayOf(movements[next].at, zone()) > day) {
        const mv = movements[next++];
        const item = byId.get(mv.itemId);
        if (item) value[item.kind] -= mv.qty * item.cost;
      }
      sum += Object.values(value).reduce((a, b) => a + b, 0);
      if (bucket(days) === 'day' || weekday(day) === 1 || d === 0) points.push({ label: day, raw: Math.round(value.RAW), part: Math.round(value.PART), consumable: Math.round(value.CONSUMABLE), finished: Math.round(value.FINISHED) });
    }
    const used = movements.filter((x) => x.kind === 'ISSUE').reduce((t, x) => t + x.cost, 0);
    const scores = suppliers.map((s) => {
      const own = orders.filter((p) => p.supplierId === s.id);
      const done = own.filter((p) => p.receivedAt);
      const late = done.filter((p) => p.receivedAt && dayOf(p.receivedAt, zone()) > p.expected).length;
      return { name: s.name, onTime: done.length ? 1 - late / done.length : 0, leadDays: done.length ? done.reduce((t, p) => t + ((p.receivedAt?.getTime() ?? 0) - p.createdAt.getTime()) / DAY, 0) / done.length : 0, spend: own.reduce((t, p) => t + orderTotal(p), 0) };
    });
    const first = points.at(-1);
    return {
      value: points.reverse(), suppliers: scores.filter((s) => s.spend > 0).sort((a, b) => b.spend - a.spend), spend: scores.filter((s) => s.spend > 0).map((s) => ({ label: s.name, value: s.spend })).sort((a, b) => b.value - a.value),
      turns: sum ? (used / (sum / days)) * (365 / days) : 0, valueNow: Math.round(now), valueBefore: first ? first.raw + first.part + first.consumable + first.finished : 0,
    };
  }
}
