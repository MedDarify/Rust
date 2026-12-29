import { Injectable } from '@nestjs/common';
import { Brackets, DataSource, type EntityManager, In } from 'typeorm';
import { call } from '../common/context.js';
import { iso } from '../common/database.js';
import { log } from '../common/outbox.js';
import { clash, missing, wrong } from '../common/problem.js';
import { daysAgo, like, zone } from '../common/zone.js';
import { daysLeft, free, level, round, takeOldest } from '../core/stock.js';
import { addDays, at, dayOf } from '../core/time.js';
import type { ItemKind } from '../demo/company.js';
import type { Hits, Id, Text } from '../gen/kerf/common.js';
import type * as pb from '../gen/kerf/supply.js';
import { BomLine, Item, Lot, Movement, type MovementKind, PurchaseLine, PurchaseOrder, Reservation } from './entities.js';
import { showPurchase } from './views.js';

const PAGE = 30;
/** The pace of use is measured over this many days. */
const WINDOW = 60;
const target = (id: string) => `inventory/${id}`;
const amount = (n: number, unit: string) => `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${unit}`;
export const showLot = (l: Lot): pb.Lot => ({ id: l.id, code: l.code, itemId: l.itemId, sku: l.item.sku, itemName: l.item.name, unit: l.item.unit, qty: l.qty, received: l.received, receivedAt: iso(l.receivedAt), status: l.status, source: l.source });
export const showMovement = (m: Movement): pb.Movement => ({ id: m.id, at: iso(m.at), itemId: m.itemId, sku: m.item.sku, itemName: m.item.name, unit: m.item.unit, kind: m.kind, qty: m.qty, balance: m.balance, ref: m.ref, actor: m.actor });

@Injectable()
export class StockService {
  constructor(private readonly db: DataSource) {}

  /** Items with what is on order and how fast they go. */
  async view(items: Item[]): Promise<pb.Item[]> {
    if (!items.length) return [];
    const ids = items.map((i) => i.id);
    const [ordered, used] = (await Promise.all([
      this.db.query(`SELECT l.item_id AS id, sum(l.qty - l.received) AS n FROM purchase_line l JOIN purchase_order p ON p.id = l.purchase_order_id WHERE p.status IN ('SENT', 'PARTIAL') AND l.item_id = ANY($1) GROUP BY 1`, [ids]),
      this.db.query(`SELECT item_id AS id, -sum(qty) AS n FROM movement WHERE kind IN ('ISSUE', 'SHIP') AND at > now() - make_interval(days => $2) AND item_id = ANY($1) GROUP BY 1`, [ids, WINDOW]),
    ])) as { id: string; n: number }[][];
    const of = (rows: { id: string; n: number }[], id: string) => Number(rows.find((r) => r.id === id)?.n ?? 0);
    return items.map((i) => ({
      id: i.id, sku: i.sku, name: i.name, kind: i.kind, unit: i.unit, cost: i.cost, onHand: i.onHand, reserved: i.reserved, held: i.held, onOrder: round(of(ordered, i.id)), reorderAt: i.reorderAt, reorderQty: i.reorderQty, bin: i.bin,
      supplierId: i.supplierId, supplier: i.supplier?.name, leadDays: i.supplier?.leadDays ?? 0, level: level(i), daysLeft: daysLeft(free(i), of(used, i.id), WINDOW),
    }));
  }
  private async one(id: string) {
    const item = await this.db.manager.findOne(Item, { where: { id }, relations: { supplier: true } });
    if (!item) throw missing('item');
    return (await this.view([item]))[0];
  }

  async listItems({ q, kind, level: wanted, page }: pb.ItemQuery): Promise<pb.ItemPage> {
    const m = this.db.manager;
    const find = m.createQueryBuilder(Item, 'i').leftJoinAndSelect('i.supplier', 's').orderBy('i.kind', 'DESC').addOrderBy('i.name');
    if (kind) find.andWhere('i.kind = :kind', { kind });
    if (q) find.andWhere(new Brackets((b) => b.where('i.name ILIKE :q', { q: like(q) }).orWhere('i.sku ILIKE :q').orWhere('i.bin ILIKE :q').orWhere('s.name ILIKE :q')));
    if (wanted === 'LOW') find.andWhere('i.onHand - i.reserved - i.held < i.reorderAt');
    const [items, total] = await find.take(PAGE).skip(page * PAGE).getManyAndCount();
    const [all] = (await this.db.query('SELECT coalesce(sum(on_hand * cost), 0) AS value, count(*) FILTER (WHERE on_hand - reserved - held < reorder_at) AS low FROM item')) as { value: number; low: number }[];
    return { items: await this.view(items), total, value: Math.round(all.value), low: all.low };
  }

  async getItem({ id }: Id): Promise<pb.ItemDetail> {
    const item = await this.one(id);
    const m = this.db.manager;
    const from = daysAgo(89);
    const [lots, movements, madeOf, usedIn, recent, lines] = await Promise.all([
      m.createQueryBuilder(Lot, 'l').innerJoinAndSelect('l.item', 'i').where('l.itemId = :id AND l.qty > 0', { id }).orderBy('l.receivedAt').getMany(),
      m.find(Movement, { where: { itemId: id }, relations: { item: true }, order: { at: 'DESC' }, take: 20 }),
      m.find(BomLine, { where: { productId: id }, relations: { item: true } }),
      m.find(BomLine, { where: { itemId: id }, relations: { product: true } }),
      m.createQueryBuilder(Movement, 'm').where('m.itemId = :id AND m.at >= :from', { id, from: at(from, 0, zone()) }).orderBy('m.at', 'DESC').getMany(),
      m.find(PurchaseLine, { where: { itemId: id }, relations: { purchaseOrder: true }, order: { purchaseOrder: { createdAt: 'DESC' } }, take: 6 }),
    ]);
    // From today backwards: before a movement, the shelf held that much less.
    let stock = item.onHand;
    let next = 0;
    const balance = Array.from({ length: 90 }, (_, i) => addDays(from, 89 - i)).map((label) => {
      while (next < recent.length && dayOf(recent[next].at, zone()) > label) stock -= recent[next++].qty;
      return { label, value: round(stock) };
    });
    const orders = lines.length ? await m.find(PurchaseOrder, { where: { id: In(lines.map((l) => l.purchaseOrderId)) }, relations: { supplier: true, lines: { item: true } }, order: { createdAt: 'DESC' } }) : [];
    const bom = (i: Item, qty: number) => ({ itemId: i.id, sku: i.sku, name: i.name, unit: i.unit, qty });
    return { item, lots: lots.map(showLot), movements: movements.map(showMovement), madeOf: madeOf.map((b) => bom(b.item, b.qty)), usedIn: usedIn.map((b) => bom(b.product, b.qty)), balance: balance.reverse(), orders: orders.map(showPurchase) };
  }

  async saveItem(q: pb.SaveItemRequest): Promise<pb.Item> {
    const id = await this.db.transaction(async (tx) => {
      const same = await tx.findOneBy(Item, { sku: q.sku });
      if (same && same.id !== q.id) throw clash('Another item has this number.', 'sku');
      const fields = { sku: q.sku, name: q.name, unit: q.unit, cost: q.cost, reorderAt: q.reorderAt, reorderQty: q.reorderQty, bin: q.bin, supplierId: q.supplierId ?? null };
      if (q.id) {
        const { affected } = await tx.update(Item, q.id, fields);
        if (!affected) throw missing('item');
        await log(tx, 'inventory', `Changed ${q.sku}`, q.name, target(q.id));
        return q.id;
      }
      const made = await tx.save(tx.create(Item, { ...fields, kind: q.kind as ItemKind }));
      await log(tx, 'inventory', `Added ${q.sku}`, q.name, target(made.id));
      return made.id;
    });
    return this.one(id);
  }

  /** Always in the same order, so two orders that need the same items never block each other. */
  async lock(tx: EntityManager, ids: string[]) {
    const rows = await tx.find(Item, { where: { id: In(ids) }, order: { id: 'ASC' }, lock: { mode: 'pessimistic_write' } });
    return new Map(rows.map((i) => [i.id, i]));
  }

  /** Every change of stock goes through here. Needs the locked item. */
  async move(tx: EntityManager, item: Item, kind: MovementKind, qty: number, ref: string) {
    const now = new Date();
    if (qty > 0) {
      const [{ n }] = (await tx.query(`SELECT count(*) AS n FROM lot WHERE received_at >= $1`, [at(dayOf(now, zone()), 0, zone())])) as { n: number }[];
      await tx.insert(Lot, { code: `L${dayOf(now, zone()).slice(2).replaceAll('-', '')}-${String(n + 1).padStart(3, '0')}`, itemId: item.id, qty, received: qty, receivedAt: now, source: ref });
    } else {
      const lots = await tx.find(Lot, { where: { itemId: item.id, status: 'OK' }, order: { receivedAt: 'ASC' } });
      const takes = takeOldest(lots, -qty);
      if (!takes) throw clash(`There is not enough ${item.name} on the shelf.`);
      for (const t of takes) await tx.decrement(Lot, { id: t.lotId }, 'qty', t.qty);
    }
    item.onHand = round(item.onHand + qty);
    await tx.update(Item, item.id, { onHand: item.onHand });
    await tx.insert(Movement, { at: now, itemId: item.id, kind, qty: round(qty), balance: item.onHand, cost: Math.round(Math.abs(qty) * item.cost), ref, actor: call().actor });
  }

  async adjustStock({ id, counted, reason }: pb.AdjustRequest): Promise<pb.Item> {
    await this.db.transaction(async (tx) => {
      const item = (await this.lock(tx, [id])).get(id);
      if (!item) throw missing('item');
      const diff = round(counted - item.onHand);
      if (diff === 0) throw wrong('That is what the system says already.', 'counted');
      if (counted < item.reserved + item.held) throw clash(`${amount(item.reserved + item.held, item.unit)} are reserved or on hold. Free them before you count less.`, 'counted');
      await this.move(tx, item, 'ADJUST', diff, reason);
      await log(tx, 'inventory', `Counted ${item.sku}`, `${amount(counted, item.unit)} (${diff > 0 ? '+' : ''}${diff}): ${reason}`, target(id));
    });
    return this.one(id);
  }

  async listLots({ q, status }: pb.LotQuery): Promise<pb.LotList> {
    const find = this.db.manager.createQueryBuilder(Lot, 'l').innerJoinAndSelect('l.item', 'i').where('l.qty > 0').orderBy('l.receivedAt', 'DESC').take(100);
    if (status) find.andWhere('l.status = :status', { status });
    if (q) find.andWhere(new Brackets((b) => b.where('l.code ILIKE :q', { q: like(q) }).orWhere('i.name ILIKE :q').orWhere('i.sku ILIKE :q').orWhere('l.source ILIKE :q')));
    return { lots: (await find.getMany()).map(showLot) };
  }
  async setLotStatus({ id, status, reason }: pb.SetLotStatusRequest): Promise<pb.Lot> {
    await this.db.transaction(async (tx) => {
      const found = await tx.findOneBy(Lot, { id });
      if (!found) throw missing('lot');
      const item = (await this.lock(tx, [found.itemId])).get(found.itemId) as Item;
      const lot = await tx.findOneByOrFail(Lot, { id });
      if (lot.status === status) return;
      if (status === 'HOLD' && free(item) < lot.qty) throw clash('Work orders are waiting for this lot. Put them on hold first.');
      await tx.update(Lot, id, { status: status as Lot['status'] });
      await tx.update(Item, item.id, { held: round(item.held + (status === 'HOLD' ? lot.qty : -lot.qty)) });
      await log(tx, 'inventory', status === 'HOLD' ? `Put ${lot.code} on hold` : `Released ${lot.code}`, `${item.name}${reason ? `: ${reason}` : ''}`, target(item.id));
    });
    return showLot(await this.db.manager.findOneOrFail(Lot, { where: { id }, relations: { item: true } }));
  }

  async listMovements({ q, kind, page }: pb.MovementQuery): Promise<pb.MovementPage> {
    const find = this.db.manager.createQueryBuilder(Movement, 'm').innerJoinAndSelect('m.item', 'i').orderBy('m.at', 'DESC').take(40).skip(page * 40);
    if (kind) find.andWhere('m.kind = :kind', { kind });
    if (q) find.andWhere(new Brackets((b) => b.where('i.name ILIKE :q', { q: like(q) }).orWhere('i.sku ILIKE :q').orWhere('m.ref ILIKE :q').orWhere('m.actor ILIKE :q')));
    const [rows, total] = await find.getManyAndCount();
    return { movements: rows.map(showMovement), total };
  }

  /* What production and sales ask for */

  async getNeeds({ ref, sku, qty }: pb.BuildRequest, m = this.db.manager): Promise<pb.NeedList> {
    const product = await m.findOneBy(Item, { sku });
    if (!product) throw missing('product');
    const bom = await m.find(BomLine, { where: { productId: product.id }, relations: { item: true } });
    const [held, issued] = ref ? await Promise.all([m.findBy(Reservation, { ref }), m.findBy(Movement, { ref, kind: 'ISSUE' })]) : [[], []];
    return {
      needs: bom.map(({ item, qty: each }) => ({
        itemId: item.id, sku: item.sku, name: item.name, unit: item.unit, cost: item.cost, need: round(each * qty),
        reserved: held.find((r) => r.itemId === item.id)?.qty ?? 0, issued: round(-issued.filter((i) => i.itemId === item.id).reduce((t, i) => t + i.qty, 0)), available: free(item),
      })),
    };
  }

  async reserve(q: pb.BuildRequest): Promise<pb.NeedList> {
    return this.db.transaction(async (tx) => {
      const { needs } = await this.getNeeds(q, tx);
      const items = await this.lock(tx, needs.map((n) => n.itemId));
      if (await tx.existsBy(Reservation, { ref: q.ref })) return this.getNeeds(q, tx);
      const short = needs.filter((n) => free(items.get(n.itemId) as Item) < n.need);
      if (short.length) throw clash(`Not enough material. ${short.map((n) => `${n.name}: ${amount(n.need, n.unit)} needed, ${amount(Math.max(0, free(items.get(n.itemId) as Item)), n.unit)} free`).join('. ')}.`);
      await tx.insert(Reservation, needs.map((n) => ({ ref: q.ref, itemId: n.itemId, qty: n.need })));
      for (const n of needs) await tx.increment(Item, { id: n.itemId }, 'reserved', n.need);
      return this.getNeeds(q, tx);
    });
  }
  async release({ ref }: pb.Ref) {
    await this.db.transaction(async (tx) => {
      const rows = await tx.findBy(Reservation, { ref });
      await this.lock(tx, rows.map((r) => r.itemId));
      for (const r of rows) {
        const { affected } = await tx.delete(Reservation, { ref, itemId: r.itemId });
        if (affected) await tx.decrement(Item, { id: r.itemId }, 'reserved', r.qty);
      }
    });
    return {};
  }

  async issue({ ref }: pb.Ref): Promise<pb.Issued> {
    return this.db.transaction(async (tx) => {
      const rows = await tx.findBy(Reservation, { ref });
      const items = await this.lock(tx, rows.map((r) => r.itemId));
      const before = await tx.findBy(Movement, { ref, kind: 'ISSUE' });
      if (before.length) return { cost: before.reduce((t, m) => t + m.cost, 0) };
      if (!rows.length) throw clash('No material is reserved for this work order. Release it first.');
      let cost = 0;
      for (const r of rows) {
        const item = items.get(r.itemId) as Item;
        await tx.delete(Reservation, { ref, itemId: r.itemId });
        await tx.decrement(Item, { id: item.id }, 'reserved', r.qty);
        await this.move(tx, item, 'ISSUE', -r.qty, ref);
        cost += Math.round(r.qty * item.cost);
      }
      return { cost };
    });
  }
  async produce({ ref, sku, qty }: pb.ProduceRequest) {
    await this.db.transaction(async (tx) => {
      const product = await tx.findOneBy(Item, { sku });
      if (!product) throw missing('product');
      const item = (await this.lock(tx, [product.id])).get(product.id) as Item;
      if (!(await tx.existsBy(Movement, { ref, kind: 'PRODUCE' }))) await this.move(tx, item, 'PRODUCE', qty, ref);
    });
    return {};
  }

  /** How often this order left the building, minus how often it came back. */
  private async out(tx: EntityManager, ref: string) {
    const rows = await tx.findBy(Movement, { ref });
    return rows.reduce((t, m) => t + (m.kind === 'SHIP' ? -m.qty : m.kind === 'RETURN' ? -m.qty : 0), 0);
  }
  async ship({ ref, lines }: pb.ShipRequest) {
    await this.db.transaction(async (tx) => {
      const found = await tx.findBy(Item, { sku: In(lines.map((l) => l.sku)) });
      const items = await this.lock(tx, found.map((i) => i.id));
      if ((await this.out(tx, ref)) > 0) return;
      for (const l of lines) {
        const item = [...items.values()].find((i) => i.sku === l.sku);
        if (!item) throw missing('product');
        if (free(item) < l.qty) throw clash(`Only ${amount(free(item), 'pieces')} of ${item.name} are free. The order needs ${l.qty}.`);
        await this.move(tx, item, 'SHIP', -l.qty, ref);
      }
    });
    return {};
  }
  async unship({ ref }: pb.Ref) {
    await this.db.transaction(async (tx) => {
      const rows = await tx.findBy(Movement, { ref, kind: 'SHIP' });
      const items = await this.lock(tx, rows.map((r) => r.itemId));
      if ((await this.out(tx, ref)) <= 0) return;
      for (const r of rows) await this.move(tx, items.get(r.itemId) as Item, 'RETURN', -r.qty, ref);
    });
    return {};
  }

  async search({ text }: Text): Promise<Hits> {
    const q = like(text);
    const items = await this.db.manager.createQueryBuilder(Item, 'i').where('i.name ILIKE :q OR i.sku ILIKE :q', { q }).take(5).getMany();
    const orders = await this.db.manager.createQueryBuilder(PurchaseOrder, 'p').innerJoinAndSelect('p.supplier', 's').where('p.number ILIKE :q OR s.name ILIKE :q', { q }).orderBy('p.createdAt', 'DESC').take(4).getMany();
    return { hits: [...items.map((i) => ({ kind: 'item', id: i.id, title: `${i.sku} ${i.name}`, note: `${amount(i.onHand, i.unit)} in stock` })), ...orders.map((p) => ({ kind: 'purchase-order', id: p.id, title: `${p.number} ${p.supplier.name}`, note: p.status.toLowerCase() }))] };
  }

  /** Movements since a day, newest first. For the reports. */
  since(from: string) {
    return this.db.manager.createQueryBuilder(Movement, 'm').where('m.at >= :from', { from: at(from, 0, zone()) }).orderBy('m.at', 'DESC').getMany();
  }
}
