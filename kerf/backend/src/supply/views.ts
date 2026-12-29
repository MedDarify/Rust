import { iso, isoOr } from '../common/database.js';
import { today } from '../common/zone.js';
import type * as pb from '../gen/kerf/supply.js';
import type { PurchaseOrder } from './entities.js';

/** Needs the supplier and the lines with their items. */
export const showPurchase = (p: PurchaseOrder): pb.PurchaseOrder => ({
  id: p.id, number: p.number, supplierId: p.supplierId, supplier: p.supplier.name, status: p.status, createdAt: iso(p.createdAt), expected: p.expected, receivedAt: isoOr(p.receivedAt), createdBy: p.createdBy,
  total: p.lines.reduce((t, l) => t + Math.round(l.qty * l.price), 0), late: ['SENT', 'PARTIAL'].includes(p.status) && p.expected < today(),
  lines: p.lines.map((l) => ({ id: l.id, itemId: l.itemId, sku: l.item.sku, name: l.item.name, unit: l.item.unit, qty: l.qty, received: l.received, price: l.price })).sort((a, b) => a.sku.localeCompare(b.sku)),
});
