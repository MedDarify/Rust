import type { AgentKind } from '../core/access.js';
import { marginOf, priceFor, usd } from '../core/money.js';
import { firstGap, type Slot } from '../core/schedule.js';
import { free, toOrder } from '../core/stock.js';
import { clock, dayName, HOUR, MINUTE } from '../core/time.js';
import type { Fact } from '../gen/kerf/agents.js';
import type { JobCost, Ncr, Operation, WorkCenter, WorkCenterDetail, WorkOrder } from '../gen/kerf/production.js';
import type { Product } from '../gen/kerf/sales.js';
import type { Item } from '../gen/kerf/supply.js';

export type Action =
  | { type: 'purchase'; supplierId: string; lines: { itemId: string; qty: number }[] }
  | { type: 'move'; operationId: string; centerId: string; start: string }
  | { type: 'ncr'; workOrderId: string; title: string; detail: string; qty: number; severity: string }
  | { type: 'ticket'; centerId: string; title: string; detail: string; severity: string }
  | { type: 'price'; sku: string; price: number };

/** The key says what a suggestion is about, so nobody is asked the same thing twice. */
export type Draft = { key: string; agent: AgentKind; title: string; reason: string; effect: string; facts: Fact[]; target: string; amount?: number; action: Action };

const n = (x: number, unit = '') => `${x.toLocaleString('en-US', { maximumFractionDigits: 1 })}${unit && ` ${unit}`}`;
const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** One order per supplier for everything that runs low and isn't on its way. */
export function buyer(items: readonly Item[]): Draft[] {
  const low = items
    .filter((i) => i.supplierId && i.reorderQty > 0)
    .map((i) => ({ item: i, qty: toOrder(free(i), i.onOrder, i.reorderAt, i.reorderQty) }))
    .filter((x) => x.qty > 0);
  return [...Map.groupBy(low, (x) => x.item.supplierId as string)].map(([supplierId, lines]) => {
    const supplier = lines[0].item.supplier ?? 'the supplier';
    const amount = lines.reduce((t, l) => t + Math.round(l.qty * l.item.cost), 0);
    const first = lines.reduce((a, b) => ((b.item.daysLeft ?? 999) < (a.item.daysLeft ?? 999) ? b : a), lines[0]).item;
    const soon = first.daysLeft != null && first.daysLeft < first.leadDays;
    return {
      key: `buy:${supplierId}`, agent: 'BUYER', amount,
      title: `Order ${lines.length === 1 ? lines[0].item.name : plural(lines.length, 'item')} from ${supplier}`,
      reason: first.daysLeft == null ? `${first.name} is below its reorder point.` : `${first.name} lasts ${plural(first.daysLeft, 'more day')}, and ${supplier} needs ${plural(first.leadDays, 'day')} to deliver.${soon ? ' It will run out before that.' : ''}`,
      effect: `Sends a purchase order for ${usd(amount)} to ${supplier}.`,
      facts: lines.map((l) => ({ label: l.item.name, value: `${n(l.qty, l.item.unit)} (${n(free(l.item), l.item.unit)} free)` })),
      target: lines.length === 1 ? `inventory/${lines[0].item.id}` : `suppliers/${supplierId}`,
      action: { type: 'purchase', supplierId, lines: lines.map((l) => ({ itemId: l.item.id, qty: l.qty })) },
    };
  });
}

/** Moves a step of a late order, or one that waits for a stopped machine, to a machine that is free earlier. */
export function scheduler(orders: readonly WorkOrder[], ops: readonly Operation[], centers: readonly WorkCenter[], now: number, tz: string): Draft[] {
  const drafts: Draft[] = [];
  const taken = new Map<string, Slot[]>();
  for (const o of ops) if (o.status !== 'DONE') taken.set(o.centerId, [...(taken.get(o.centerId) ?? []), { start: Date.parse(o.plannedStart), end: Math.max(Date.parse(o.plannedEnd), o.status === 'RUNNING' ? now : 0) }]);
  for (const o of ops) {
    if (o.status !== 'READY' && o.status !== 'WAITING') continue;
    const order = orders.find((w) => w.id === o.workOrderId);
    const from = centers.find((c) => c.id === o.centerId);
    if (!order || !from || order.status === 'HOLD' || !(order.late || from.state === 'DOWN')) continue;
    const before = ops.filter((x) => x.workOrderId === o.workOrderId && x.seq < o.seq && x.status !== 'DONE').map((x) => Date.parse(x.plannedEnd));
    const length = o.plannedMinutes * MINUTE;
    const earliest = Math.max(now + 15 * MINUTE, ...before);
    const options = centers.filter((c) => c.kind === from.kind && c.id !== from.id && c.state !== 'DOWN').map((c) => ({ c, start: firstGap(taken.get(c.id) ?? [], earliest, length) }));
    const best = options.sort((a, b) => a.start - b.start).at(0);
    const gain = best ? (Date.parse(o.plannedStart) - best.start) / HOUR : 0;
    if (!best || (gain < 3 && from.state !== 'DOWN') || gain < 0) continue;
    taken.set(best.c.id, [...(taken.get(best.c.id) ?? []), { start: best.start, end: best.start + length }]);
    const when = `${dayName(new Date(best.start), tz)} at ${clock(new Date(best.start), tz)}`;
    drafts.push({
      key: `move:${o.id}`, agent: 'SCHEDULER', title: `Move "${o.name}" of ${o.number} to ${best.c.name}`,
      reason: from.state === 'DOWN' ? `${from.name} is stopped (${from.stateNote ?? 'no reason given'}), and ${best.c.name} is free ${when}.` : `${o.number} is due ${dayName(new Date(`${order.due}T12:00:00Z`), 'UTC')} and running late. ${best.c.name} can start ${n(gain)} hours earlier than ${from.name}.`,
      effect: `Plans the step on ${best.c.name}, ${when}.`,
      facts: [{ label: 'Now planned', value: `${from.name}, ${dayName(new Date(o.plannedStart), tz)} at ${clock(new Date(o.plannedStart), tz)}` }, { label: 'Better', value: `${best.c.name}, ${when}` }, { label: 'Customer', value: order.customer || 'Stock' }],
      target: `work-orders/${o.workOrderId}`, action: { type: 'move', operationId: o.id, centerId: best.c.id, start: new Date(best.start).toISOString() },
    });
  }
  return drafts.slice(0, 4);
}

/** Orders that lost many parts without anybody writing down why. */
export function quality(orders: readonly WorkOrder[], ncrs: readonly Ncr[]): Draft[] {
  return orders
    .filter((w) => w.scrap >= 3 && w.scrap / w.qty >= 0.03 && !ncrs.some((r) => r.workOrderId === w.id))
    .slice(0, 4)
    .map((w) => {
      const share = `${n((w.scrap / w.qty) * 100)}%`;
      const title = 'More scrap than usual';
      return {
        key: `ncr:${w.id}`, agent: 'QUALITY', title: `Write a quality report for ${w.number}`,
        reason: `${w.scrap} of ${w.qty} parts of ${w.itemName} were scrapped (${share}), and nobody noted the cause.`,
        effect: `Opens a report for ${plural(w.scrap, 'part')} so the cause gets looked at.`,
        facts: [{ label: 'Scrap', value: `${w.scrap} of ${w.qty}` }, { label: 'Usual limit', value: '3%' }, { label: 'Customer', value: w.customer || 'Stock' }],
        target: `work-orders/${w.id}`, action: { type: 'ncr', workOrderId: w.id, title, detail: `${w.scrap} of ${w.qty} parts were scrapped (${share}).`, qty: w.scrap, severity: w.scrap / w.qty > 0.05 ? 'MAJOR' : 'MINOR' },
      };
    });
}

/** Machines that keep stopping although nobody repairs them. */
export function maintenance(centers: readonly WorkCenterDetail[], now: number): Draft[] {
  return centers.flatMap((d) => {
    const c = d.center;
    const stops = d.downtimes.filter((s) => Date.parse(s.from) > now - 14 * 24 * HOUR);
    const minutes = stops.reduce((t, s) => t + s.minutes, 0);
    if (!c || stops.length < 10 || minutes < 1800 || d.tickets.some((t) => t.status !== 'DONE')) return [];
    const [reason] = [...Map.groupBy(stops, (s) => s.reason)].sort((a, b) => b[1].length - a[1].length)[0];
    return [{
      key: `ticket:${c.id}`, agent: 'MAINTENANCE' as const, title: `Have ${c.name} looked at`,
      reason: `It stopped ${stops.length} times in two weeks, ${n(minutes / 60)} hours in all. Most often: ${reason.toLowerCase()}.`,
      effect: 'Opens a maintenance ticket.', facts: [{ label: 'Stops', value: String(stops.length) }, { label: 'Lost time', value: `${n(minutes / 60)} h` }, { label: 'Lost machine cost', value: usd(Math.round((minutes / 60) * c.hourlyRate)) }],
      target: `work-centers/${c.id}`, amount: Math.round((minutes / 60) * c.hourlyRate), action: { type: 'ticket' as const, centerId: c.id, title: reason, detail: `${stops.length} stops in two weeks, ${n(minutes / 60)} hours in all.`, severity: minutes > 480 ? 'HIGH' : 'NORMAL' },
    }];
  });
}

/** Products that cost clearly more to make than the price list thinks. */
export function estimator(jobs: readonly JobCost[], products: readonly Product[]): Draft[] {
  return products.flatMap((p) => {
    const own = jobs.filter((j) => j.itemName === p.name && j.status === 'DONE' && j.actual && j.estimate);
    const pieces = own.reduce((t, j) => t + j.qty, 0);
    if (own.length < 4 || !pieces) return [];
    const actual = Math.round(own.reduce((t, j) => t + (j.actual?.total ?? 0), 0) / pieces);
    const estimate = Math.round(own.reduce((t, j) => t + (j.estimate?.total ?? 0), 0) / pieces);
    if (actual < estimate * 1.15) return [];
    const price = priceFor(actual, marginOf(p.price, estimate));
    if (price <= p.price * 1.02) return [];
    return [{
      key: `price:${p.sku}:${price}`, agent: 'ESTIMATOR' as const, title: `Raise the price of ${p.name} to ${usd(price)}`,
      reason: `The last ${own.length} jobs cost ${usd(actual)} a piece, not ${usd(estimate)} as planned. At ${usd(p.price)} the margin is ${n(marginOf(p.price, actual) * 100)}%.`,
      effect: `Changes the list price from ${usd(p.price)} to ${usd(price)}. Orders that exist keep their price.`,
      facts: [{ label: 'Planned cost', value: usd(estimate) }, { label: 'Real cost', value: usd(actual) }, { label: 'Price now', value: usd(p.price) }],
      target: 'products', amount: price - p.price, action: { type: 'price' as const, sku: p.sku, price },
    }];
  });
}
