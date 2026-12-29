import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { Counter } from '../common/counter.js';
import { round } from '../core/stock.js';
import { DAY, HOUR } from '../core/time.js';
import { MATERIALS, PRODUCTS, SUPPLIERS } from '../demo/company.js';
import { itemId, type Sample, sample, supplierId, unitCost } from '../demo/plan.js';
import { BomLine, Item, Lot, Movement, PurchaseLine, PurchaseOrder, Reservation, Supplier } from './entities.js';

/** The catalogue always, the stock and its history only for the sample company. */
@Injectable()
export class SeedService implements OnModuleInit {
  constructor(private readonly db: DataSource) {}

  async onModuleInit() {
    const s = process.env.DEMO_PASSWORD ? sample(new Date()) : null;
    await this.db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(1)');
      if (await tx.count(Item)) return;
      await tx.insert(Supplier, SUPPLIERS.map(([name, contact, city, leadDays], i) => ({ id: supplierId(i), name, contact, city, leadDays, email: `orders@${name.toLowerCase().replace(/[^a-z]+/g, '-')}.example` })));
      const stock = new Map(s?.items.map((i) => [i.id, i]));
      await tx.insert(Item, MATERIALS.map(([sku, name, kind, unit, cost, supplier, bin]) => {
        const i = stock.get(itemId(sku));
        return { id: itemId(sku), sku, name, kind, unit, cost, bin, supplierId: supplierId(supplier), onHand: i?.onHand ?? 0, reorderAt: i?.reorderAt ?? 0, reorderQty: i?.reorderQty ?? 0 };
      }));
      await tx.insert(Item, PRODUCTS.map((p, i) => ({ id: itemId(p.sku), sku: p.sku, name: p.name, kind: 'FINISHED' as const, unit: 'pcs', cost: unitCost(p), bin: `F1-0${i + 1}`, onHand: stock.get(itemId(p.sku))?.onHand ?? 0 })));
      await tx.insert(BomLine, PRODUCTS.flatMap((p) => p.bom.map(([sku, qty]) => ({ productId: itemId(p.sku), itemId: itemId(sku), qty }))));
      if (s) await this.history(tx, s);
    });
  }

  private async history(tx: EntityManager, s: Sample) {
    const rows = async <T extends object>(entity: new () => T, list: Partial<T>[]) => {
      for (let i = 0; i < list.length; i += 500) await tx.insert(entity, list.slice(i, i + 500) as never);
    };
    const cost = new Map(s.items.map((i) => [i.id, i.cost]));
    await rows(Movement, s.movements.map((m) => ({ ...m, at: new Date(m.at), cost: Math.round(Math.abs(m.qty) * (cost.get(m.itemId) ?? 0)) })));
    await rows(Lot, s.lots.map(({ at, ...l }) => ({ ...l, receivedAt: new Date(at) })));
    await rows(PurchaseOrder, s.purchases.map((p) => ({ id: p.id, number: p.number, supplierId: supplierId(p.supplier), status: p.status, createdAt: new Date(p.created), expected: new Date(p.expected + 12 * HOUR).toISOString().slice(0, 10), receivedAt: p.receivedAt ? new Date(p.receivedAt) : null, createdBy: 'Priya Raman' })));
    await rows(PurchaseLine, s.purchases.flatMap((p) => p.lines.map((l) => ({ ...l, purchaseOrderId: p.id }))));

    // What the released orders still need stays promised to them, as far as the shelf allows.
    const free = new Map(s.items.map((i) => [i.id, i.onHand]));
    for (const w of s.workOrders.filter((x) => ['RELEASED', 'HOLD'].includes(x.status))) {
      for (const [sku, n] of PRODUCTS.find((p) => p.sku === w.sku)?.bom ?? []) {
        const id = itemId(sku);
        const need = round(n * w.qty);
        const have = free.get(id) ?? 0;
        // The truck was there this morning.
        if (have < need) {
          const extra = Math.ceil((need - have) * 1.1);
          const item = await tx.findOneByOrFail(Item, { id });
          await tx.update(Item, id, { onHand: round(item.onHand + extra) });
          await tx.insert(Lot, { code: `L-${w.number.slice(3)}`, itemId: id, qty: extra, received: extra, receivedAt: new Date(s.now - HOUR), source: 'Recount' });
          await tx.insert(Movement, { at: new Date(s.now - HOUR), itemId: id, kind: 'ADJUST', qty: extra, balance: round(item.onHand + extra), cost: Math.round(extra * item.cost), ref: 'Recount', actor: 'Mateo Rivas' });
          free.set(id, have + extra);
        }
        free.set(id, round((free.get(id) ?? 0) - need));
        await tx.insert(Reservation, { ref: w.number, itemId: id, qty: need });
        await tx.increment(Item, { id }, 'reserved', need);
      }
    }
    // One lot waits for its papers.
    const [lot] = await tx.find(Lot, { where: { itemId: itemId('BR-LM20') }, order: { receivedAt: 'DESC' }, take: 1 });
    if (lot && lot.qty > 0 && lot.qty < (free.get(lot.itemId) ?? 0)) {
      await tx.update(Lot, lot.id, { status: 'HOLD' });
      await tx.update(Item, lot.itemId, { held: lot.qty });
    }
    await tx.insert(Counter, { name: 'PO', value: 1000 + s.purchases.length });
    new Logger('Sample').log(`${s.movements.length} stock movements are ready, the first one ${Math.round((s.now - (s.movements[0]?.at ?? s.now)) / DAY)} days ago`);
  }
}
