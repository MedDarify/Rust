import { type Money, jobCost, plannedMinutes } from '../core/cost.js';
import { priceFor } from '../core/money.js';
import { inside } from '../core/quality.js';
import { fixedId, random } from '../core/random.js';
import { type Machine, plan as planSteps } from '../core/schedule.js';
import { round, toOrder } from '../core/stock.js';
import { DAY, HOUR, MINUTE } from '../core/time.js';
import { CENTERS, CUSTOMERS, type ItemKind, type Kind, MATERIALS, OPERATORS, type Product, PRODUCTS, SUPPLIERS } from './company.js';

/*
 * One year of a small factory, played forward from a seed. Every service runs this on its first start
 * and keeps its own part, so the numbers agree between them although nobody copies anything.
 */

export type SampleOp = { id: string; workOrderId: string; seq: number; name: string; kind: Kind; centerId: string; setup: number; run: number; qty: number; good: number; scrap: number; start: number; end: number; plannedEnd: number; status: 'WAITING' | 'READY' | 'RUNNING' | 'DONE'; operator: string };
export type SampleWorkOrder = { id: string; number: string; sku: string; name: string; qty: number; good: number; scrap: number; status: 'PLANNED' | 'RELEASED' | 'RUNNING' | 'HOLD' | 'DONE'; priority: 'LOW' | 'NORMAL' | 'HIGH' | 'RUSH'; due: number; created: number; released: number; started: number; finished: number; customer: string; orderId: string; orderNumber: string; lineId: string; ops: SampleOp[]; estimate: Money; material: number; hold: string | null };
export type SampleLine = { id: string; sku: string; name: string; qty: number; price: number; workOrder: SampleWorkOrder };
export type SampleOrder = { id: string; number: string; customer: number; created: number; promised: number; shipped: number | null; ready: boolean; lines: SampleLine[]; quoteId: string };
export type SampleQuote = { id: string; number: string; customer: number; created: number; validUntil: number; wanted: number; status: 'DRAFT' | 'SENT' | 'WON' | 'LOST' | 'EXPIRED'; lines: { id: string; sku: string; name: string; qty: number; price: number }[]; order: SampleOrder | null };
export type SampleInvoice = { id: string; number: string; order: SampleOrder; issued: number; due: number; amount: number; payments: { id: string; at: number; amount: number; method: 'TRANSFER' | 'CARD' | 'CHECK' }[] };
export type SampleItem = { id: string; sku: string; name: string; kind: ItemKind; unit: string; cost: number; supplier: number | null; bin: string; reorderAt: number; reorderQty: number; onHand: number };
export type SampleMovement = { id: string; at: number; itemId: string; kind: 'RECEIVE' | 'ISSUE' | 'PRODUCE' | 'SHIP' | 'ADJUST'; qty: number; balance: number; ref: string; actor: string };
export type SampleLot = { id: string; code: string; itemId: string; qty: number; received: number; at: number; source: string };
export type SamplePurchase = { id: string; number: string; supplier: number; status: 'DRAFT' | 'SENT' | 'PARTIAL' | 'RECEIVED'; created: number; expected: number; receivedAt: number | null; lines: { id: string; itemId: string; qty: number; received: number; price: number }[] };
export type SampleStop = { id: string; centerId: string; reason: string; from: number; to: number | null };

const QTY: Record<string, [number, number]> = { 'KF-1010': [80, 320], 'KF-1020': [24, 90], 'KF-1030': [50, 180], 'KF-2010': [20, 80], 'KF-2020': [80, 300], 'KF-2030': [16, 60], 'KF-3010': [20, 80], 'KF-3020': [40, 160] };
export const STOPS = ['Tool change', 'Waiting for material', 'Spindle warm-up fault', 'Coolant leak', 'Program error', 'Operator break', 'Sensor alarm'];
export const itemId = (sku: string) => fixedId(`item:${sku}`);
export const centerId = (code: string) => fixedId(`center:${code}`);
export const customerId = (i: number) => fixedId(`customer:${i}`);
export const supplierId = (i: number) => fixedId(`supplier:${i}`);

const materialCost = new Map(MATERIALS.map(([sku, , , , cost]) => [sku, cost]));
export const bomCost = (p: Product, qty: number) => Math.round(p.bom.reduce((sum, [sku, n]) => sum + n * (materialCost.get(sku) ?? 0), 0) * qty);
const rates = new Map(CENTERS.map(([, , kind, rate]) => [kind, rate]));
/** What one piece costs in a usual batch, and the list price that follows from it. */
export function unitCost(p: Product) {
  const [low, high] = QTY[p.sku];
  const batch = (low + high) / 2;
  return Math.round(jobCost(bomCost(p, batch), p.steps.map(([, kind, setup, run]) => ({ minutes: plannedMinutes(setup, run, batch), hourlyRate: rates.get(kind) ?? 0 }))).total / batch);
}
export const listPrice = (p: Product) => priceFor(unitCost(p), p.margin);

export type Sample = ReturnType<typeof sample>;

export function sample(clock: Date) {
  const now = clock.getTime();
  const today = Math.floor(now / DAY) * DAY;
  const r = random('tamarack');
  const centers = CENTERS.map(([code, name, kind, rate]) => ({ id: centerId(code), code, name, kind, rate }));
  const machines = new Map<string, Machine[]>();
  for (const c of centers) machines.set(c.kind, [...(machines.get(c.kind) ?? []), { id: c.id, busy: [] }]);
  const rateOf = new Map(centers.map((c) => [c.id, c.rate]));
  const buyers = CUSTOMERS.flatMap(([, , , , weight], i) => Array<number>(weight).fill(i));

  const orders: SampleOrder[] = [];
  const quotes: SampleQuote[] = [];
  const workOrders: SampleWorkOrder[] = [];

  for (let d = -365; d <= 0; d++) {
    const day = today + d * DAY;
    const weekend = [0, 6].includes(new Date(day).getUTCDay());
    // Business grows a little over the year.
    const n = weekend ? 0 : 1 + (r.chance(0.5 + 0.2 * ((365 + d) / 365)) ? 1 : 0) + (r.chance(0.24) ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const created = day + (14 + r.next() * 7) * HOUR;
      const customer = r.pick(buyers);
      const wares = r.shuffle(PRODUCTS).slice(0, r.chance(0.32) ? 2 : 1);
      const parts = wares.map((p) => ({ p, qty: Math.round(r.int(...QTY[p.sku]) / 5) * 5 }));
      const no = orders.length;
      const id = fixedId(`order:${no}`);
      const number = `SO-${5001 + no}`;
      const quoteId = fixedId(`quote:won:${no}`);
      const release = created + r.int(20, 170) * HOUR;
      const lines = parts.map(({ p, qty }, i): SampleLine => {
        const key = `${no}:${i}`;
        const spare = Math.max(1, Math.ceil(qty * 0.05));
        const total = qty + spare;
        // Hydraulic manifolds lose more parts than they should. Enclosures take longer than planned lately.
        const scrapAll = Math.min(spare, Math.floor(r.next() ** (p.sku === 'KF-2030' ? 0.5 : 2.6) * (spare + 1)));
        const slow = p.sku === 'KF-2010' && d > -100 ? 1.24 : 1;
        const lengths = p.steps.map(([, kind, setup, run]) => ({ kind, planned: plannedMinutes(setup, run, total), length: plannedMinutes(setup, run, total) * MINUTE * (0.98 + r.next() * 0.2) * slow }));
        const placed = planSteps(lengths, machines, release);
        const scrapAt = r.int(0, p.steps.length - 1);
        let left = total;
        const workOrderId = fixedId(`wo:${key}`);
        const ops = p.steps.map(([name, kind, setup, run], s): SampleOp => {
          const { start, end, machine } = placed[s];
          const done = end <= now;
          const running = !done && start <= now;
          const scrap = s === scrapAt ? scrapAll : 0;
          const share = done ? 1 : running ? Math.max(0, (now - start - setup * MINUTE) / (end - start - setup * MINUTE)) : 0;
          const op: SampleOp = { id: fixedId(`op:${key}:${s}`), workOrderId, seq: (s + 1) * 10, name, kind, centerId: machine, setup, run, qty: left, scrap: Math.floor(scrap * share), good: Math.floor((left - scrap) * share), start, end, plannedEnd: done ? start + lengths[s].planned * MINUTE : end, status: done ? 'DONE' : running ? 'RUNNING' : 'WAITING', operator: r.pick(OPERATORS) };
          left -= scrap;
          return op;
        });
        const started = ops[0].start;
        const finished = (ops.at(-1) as SampleOp).end;
        const isDone = finished <= now;
        const next = ops.find((o) => o.status !== 'DONE');
        if (next?.status === 'WAITING' && (next.seq > 10 || started < now + 3 * DAY)) next.status = 'READY';
        const slack = r.chance(0.11) ? -r.int(1, 3) : r.int(2, 9);
        const estimate = jobCost(bomCost(p, total), ops.map((o, s) => ({ minutes: lengths[s].planned, hourlyRate: rateOf.get(o.centerId) ?? 0 })));
        const workOrder: SampleWorkOrder = {
          id: workOrderId, number: '', sku: p.sku, name: p.name, qty: total, good: isDone ? left : 0, scrap: ops.reduce((sum, o) => sum + o.scrap, 0),
          status: isDone ? 'DONE' : started <= now ? 'RUNNING' : started < now + 3 * DAY ? 'RELEASED' : 'PLANNED',
          priority: slack < 0 ? r.pick(['HIGH', 'RUSH'] as const) : r.pick(['LOW', 'NORMAL', 'NORMAL', 'NORMAL', 'HIGH'] as const),
          due: Math.floor(finished / DAY) * DAY + slack * DAY, created: created + 2 * HOUR, released: Math.max(created + 3 * HOUR, started - 26 * HOUR), started, finished,
          customer: CUSTOMERS[customer][0], orderId: id, orderNumber: number, lineId: fixedId(`line:${key}`), ops, estimate, material: Math.round(estimate.material * (0.98 + r.next() * 0.07)), hold: null,
        };
        workOrders.push(workOrder);
        // The list price, less a little for a big batch.
        const price = Math.round((listPrice(p) * (qty > QTY[p.sku][1] * 0.7 ? 0.96 : 1)) / 25) * 25;
        return { id: workOrder.lineId, sku: p.sku, name: p.name, qty, price, workOrder };
      });
      const finished = Math.max(...lines.map((l) => l.workOrder.finished));
      const shipped = finished + r.int(8, 40) * HOUR;
      const promised = Math.max(...lines.map((l) => l.workOrder.due)) + 2 * DAY;
      const order: SampleOrder = { id, number, customer, created, promised, shipped: shipped <= now ? shipped : null, ready: finished <= now, lines, quoteId };
      orders.push(order);
      quotes.push({ id: quoteId, number: '', customer, created: created - r.int(3, 14) * DAY, validUntil: created + 20 * DAY, wanted: promised, status: 'WON', lines: lines.map((l) => ({ id: fixedId(`ql:${l.id}`), sku: l.sku, name: l.name, qty: l.qty, price: l.price })), order });
    }
    // Quotes that never became an order, and a few that are still open.
    if (!weekend && (d > -14 ? d % 2 === 0 : r.chance(0.42))) {
      const i = quotes.length;
      const created = day + (14 + r.next() * 6) * HOUR;
      const p = r.pick(PRODUCTS);
      const status = d > -4 ? 'DRAFT' : d > -14 ? 'SENT' : r.chance(0.6) ? 'LOST' : 'EXPIRED';
      if (created <= now) quotes.push({ id: fixedId(`quote:open:${d}`), number: '', customer: r.pick(buyers), created, validUntil: created + 14 * DAY, wanted: created + 45 * DAY, status, lines: [{ id: fixedId(`ql:open:${i}`), sku: p.sku, name: p.name, qty: Math.round(r.int(...QTY[p.sku]) / 5) * 5, price: listPrice(p) }], order: null });
    }
  }
  for (let i = orders.length - 1; i >= 0; i--) if (orders[i].created + 3 * HOUR > now) orders.splice(i, 1);
  const known = new Set(orders.map((o) => o.id));
  const jobs = workOrders.filter((w) => known.has(w.orderId)).sort((a, b) => a.created - b.created);
  jobs.forEach((w, i) => (w.number = `WO-${24001 + i}`));
  const offers = quotes.filter((q) => !q.order || known.has(q.order.id)).sort((a, b) => a.created - b.created);
  offers.forEach((q, i) => (q.number = `QT-${3001 + i}`));

  // Two jobs wait for an answer from the customer.
  jobs.filter((w) => w.status === 'RELEASED' && w.ops[0].status === 'READY').slice(-2).forEach((w, i) => {
    w.status = 'HOLD';
    w.hold = i ? 'The customer is changing the drawing' : 'Waiting for the material certificate';
    w.ops[0].status = 'WAITING';
  });

  /* Stops of the machines */
  const stops: SampleStop[] = [];
  for (const c of centers) {
    for (let t = today - 365 * DAY; t < now - 6 * HOUR; t += (0.8 + r.next() * 2.6) * DAY) {
      const often = c.code === 'LT-2' && t > now - 9 * DAY;
      for (let k = 0; k < (often ? 3 : 1); k++) {
        const from = t + k * 26 * HOUR + r.next() * 20 * HOUR;
        const to = from + r.int(often ? 120 : 45, often ? 300 : 330) * MINUTE;
        if (to < now) stops.push({ id: fixedId(`stop:${c.code}:${stops.length}`), centerId: c.id, reason: often ? 'Spindle warm-up fault' : r.pick(STOPS), from, to });
      }
    }
  }
  const working = new Set(jobs.flatMap((w) => w.ops.filter((o) => o.status === 'RUNNING').map((o) => o.centerId)));
  const broken = ['PT-1', 'PB-1', 'LS-1', 'AS-2', 'LT-2', 'WC-1'].map(centerId).find((id) => !working.has(id)) ?? null;
  if (broken) stops.push({ id: fixedId('stop:now'), centerId: broken, reason: 'Waiting for a spare part', from: now - 3.4 * HOUR, to: null });

  /* Money */
  const invoices: SampleInvoice[] = [];
  for (const order of orders.filter((o) => o.shipped).sort((a, b) => Number(a.shipped) - Number(b.shipped))) {
    const issued = Number(order.shipped);
    const [name, , , terms] = CUSTOMERS[order.customer];
    const amount = order.lines.reduce((sum, l) => sum + l.qty * l.price, 0);
    const due = Math.floor(issued / DAY) * DAY + terms * DAY;
    const slowPayer = name === 'Orbit Packaging' || name === 'Redwater Pumps';
    const paidAt = due + (slowPayer ? r.int(-2, 48) : r.int(-14, 6)) * DAY + 15 * HOUR;
    const i = invoices.length;
    const method = r.pick(['TRANSFER', 'TRANSFER', 'TRANSFER', 'CHECK', 'CARD'] as const);
    const payments: SampleInvoice['payments'] = [];
    if (paidAt <= now) payments.push({ id: fixedId(`pay:${i}`), at: paidAt, amount, method });
    else if (r.chance(0.12)) payments.push({ id: fixedId(`pay:${i}`), at: Math.max(issued + HOUR, now - r.int(1, 6) * DAY), amount: Math.round(amount * 0.4), method });
    invoices.push({ id: fixedId(`invoice:${i}`), number: `INV-${7001 + i}`, order, issued, due, amount, payments });
  }

  return { now, today, centers, orders, quotes: offers, workOrders: jobs, stops, invoices, broken, ...shelves(now, today, jobs, orders) };
}

/** Everything that lay on the shelves: material is bought when it runs low, used by the jobs, and parts are shipped. */
function shelves(now: number, today: number, jobs: SampleWorkOrder[], orders: SampleOrder[]) {
  const r = random('shelves');
  const first = today - 365 * DAY;
  const products = new Map(PRODUCTS.map((p) => [p.sku, p]));
  type Event = { at: number; kind: 'ISSUE' | 'PRODUCE' | 'SHIP'; itemId: string; qty: number; ref: string; actor: string };
  const events: Event[] = [];
  const used = new Map<string, number>();
  for (const w of jobs) {
    const actor = w.ops[0].operator;
    if (w.started <= now)
      for (const [sku, n] of products.get(w.sku)?.bom ?? []) {
        events.push({ at: w.started, kind: 'ISSUE', itemId: itemId(sku), qty: round(n * w.qty), ref: w.number, actor });
        used.set(sku, (used.get(sku) ?? 0) + n * w.qty);
      }
    if (w.status === 'DONE') events.push({ at: w.finished, kind: 'PRODUCE', itemId: itemId(w.sku), qty: w.good, ref: w.number, actor });
  }
  for (const o of orders) if (o.shipped) for (const l of o.lines) events.push({ at: o.shipped, kind: 'SHIP', itemId: itemId(l.sku), qty: l.qty, ref: o.number, actor: 'Renee Castel' });
  events.sort((a, b) => a.at - b.at);

  const nice = (n: number) => {
    const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
    return Math.max(1, Math.ceil(n / step) * step);
  };
  const items: SampleItem[] = [
    ...MATERIALS.map(([sku, name, kind, unit, cost, supplier, bin, cover]) => {
      const daily = (used.get(sku) ?? 1) / 365;
      const reorderAt = nice(daily * (SUPPLIERS[supplier][3] + 14));
      return { id: itemId(sku), sku, name, kind, unit, cost, supplier, bin, reorderAt, reorderQty: nice(daily * cover), onHand: 0 };
    }),
    ...PRODUCTS.map((p, i) => ({ id: itemId(p.sku), sku: p.sku, name: p.name, kind: 'FINISHED' as const, unit: 'pcs', cost: unitCost(p), supplier: null, bin: `F1-0${i + 1}`, reorderAt: 0, reorderQty: 0, onHand: 0 })),
  ];
  const byId = new Map(items.map((i) => [i.id, i]));
  const movements: SampleMovement[] = [];
  const lots: SampleLot[] = [];
  const purchases: SamplePurchase[] = [];
  const onOrder = new Map<string, number>();
  const move = (at: number, id: string, kind: SampleMovement['kind'], qty: number, ref: string, actor: string) => {
    const item = byId.get(id) as SampleItem;
    item.onHand = round(item.onHand + qty);
    movements.push({ id: fixedId(`move:${movements.length}`), at, itemId: id, kind, qty: round(qty), balance: item.onHand, ref, actor });
    if (qty > 0) lots.push({ id: fixedId(`lot:${lots.length}`), code: `L${new Date(at).toISOString().slice(2, 10).replaceAll('-', '')}-${String(lots.length % 1000).padStart(3, '0')}`, itemId: id, qty, received: qty, at, source: ref });
    else {
      let left = -qty;
      for (const lot of lots) {
        if (lot.itemId !== id || lot.qty <= 0) continue;
        const take = Math.min(lot.qty, left);
        lot.qty = round(lot.qty - take);
        left = round(left - take);
        if (left <= 0) break;
      }
    }
  };
  for (const i of items) if (i.supplier !== null) move(first, i.id, 'ADJUST', nice(i.reorderAt * 1.3 + i.reorderQty * r.next()), 'Opening count', 'Ingrid Solberg');

  const arrivals: { at: number; purchase: SamplePurchase }[] = [];
  const receive = (until: number) => {
    arrivals.sort((a, b) => a.at - b.at);
    while (arrivals.length && arrivals[0].at <= until) {
      const { at, purchase } = arrivals.shift() as (typeof arrivals)[number];
      purchase.status = 'RECEIVED';
      purchase.receivedAt = at;
      for (const l of purchase.lines) {
        l.received = l.qty;
        onOrder.set(l.itemId, round((onOrder.get(l.itemId) ?? 0) - l.qty));
        move(at, l.itemId, 'RECEIVE', l.qty, purchase.number, 'Priya Raman');
      }
    }
  };
  for (const e of events) {
    receive(e.at);
    if (e.kind === 'PRODUCE') {
      move(e.at, e.itemId, 'PRODUCE', e.qty, e.ref, e.actor);
      continue;
    }
    const item = byId.get(e.itemId) as SampleItem;
    if (item.onHand < e.qty) move(e.at, item.id, 'ADJUST', round(e.qty - item.onHand + item.reorderAt * 0.2), 'Recount', 'Mateo Rivas');
    move(e.at, e.itemId, e.kind, -e.qty, e.ref, e.actor);
    // For the last week nobody looked at the bearings and the fasteners, so the Buyer agent has work.
    if (item.supplier === null || (e.at > now - 9 * DAY && [2, 3].includes(item.supplier))) continue;
    if (item.onHand + (onOrder.get(item.id) ?? 0) >= item.reorderAt) continue;
    const [, , , leadDays, onTime] = SUPPLIERS[item.supplier];
    const lines = items
      .filter((i) => i.supplier === item.supplier && i.onHand + (onOrder.get(i.id) ?? 0) < i.reorderAt * 1.2)
      .map((i) => ({ id: fixedId(`pol:${purchases.length}:${i.sku}`), itemId: i.id, qty: Math.max(i.reorderQty, toOrder(i.onHand, onOrder.get(i.id) ?? 0, i.reorderAt, i.reorderQty)), received: 0, price: i.cost }));
    for (const l of lines) onOrder.set(l.itemId, round((onOrder.get(l.itemId) ?? 0) + l.qty));
    const created = e.at + 2 * HOUR;
    const purchase: SamplePurchase = { id: fixedId(`po:${purchases.length}`), number: `PO-${1001 + purchases.length}`, supplier: item.supplier, status: 'SENT', created, expected: Math.floor(created / DAY) * DAY + leadDays * DAY, receivedAt: null, lines };
    purchases.push(purchase);
    arrivals.push({ at: purchase.expected + (r.chance(onTime) ? -r.int(0, 1) * DAY + 9 * HOUR : r.int(1, 5) * DAY + 10 * HOUR), purchase });
  }
  receive(now);
  const waiting = purchases.filter((p) => p.status === 'SENT' && p.lines.length > 1).at(-1);
  if (waiting) {
    const [line] = waiting.lines;
    line.received = Math.floor(line.qty / 2);
    waiting.status = 'PARTIAL';
    move(now - 5 * HOUR, line.itemId, 'RECEIVE', line.received, waiting.number, 'Priya Raman');
  }
  return { items, movements, lots, purchases };
}

/** Measurements of a finished batch. `fail` puts the first one out of tolerance. */
export function measured(p: Product, seed: string, fail: boolean) {
  const r = random(seed);
  return p.measures.map(([name, nominal, tolerance, unit], i) => {
    const off = fail && i === 0 ? 1.35 : (r.next() * 1.5 - 0.75) * (nominal === 0 ? 0.5 : 1);
    const raw = nominal + off * tolerance;
    const value = Number((nominal === 0 ? Math.abs(raw) : raw).toFixed(3));
    return { name, nominal, tolerance, unit, value: fail || inside({ nominal, tolerance, value }) ? value : nominal };
  });
}
