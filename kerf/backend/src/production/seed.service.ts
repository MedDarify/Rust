import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { Counter } from '../common/counter.js';
import { zone } from '../common/zone.js';
import { add, EMPTY, type Shift } from '../core/oee.js';
import { fixedId, random } from '../core/random.js';
import { DAY, dayOf, HOUR, MINUTE, perDay } from '../core/time.js';
import { CENTERS, PRODUCTS } from '../demo/company.js';
import { centerId, measured, type Sample, sample } from '../demo/plan.js';
import { Downtime, Inspection, Ncr, Operation, Routing, ShiftLog, Ticket, WorkCenter, WorkOrder } from './entities.js';

const TITLES = ['Bore out of tolerance', 'Burrs on edges', 'Scratched surface', 'Thread gauge does not pass', 'Weld porosity', 'Coating too thin', 'Wrong hole position'];
const FAULTS: [title: string, detail: string][] = [
  ['Spindle bearing gets warm', 'Vibration above 4 mm/s after twenty minutes. Check the preload.'],
  ['Coolant level drops', 'About ten liters a day. Look at the hose behind the chip conveyor.'],
  ['Way cover sticks', 'Clean and grease the guides.'],
  ['Yearly inspection', 'Geometry check and oil change.'],
  ['Light curtain trips without reason', 'Happens a few times a shift.'],
];

/** Fills the database on the first start: machines and products always, a year of history for the sample company. */
@Injectable()
export class SeedService implements OnModuleInit {
  constructor(private readonly db: DataSource) {}

  async onModuleInit() {
    const s = process.env.DEMO_PASSWORD ? sample(new Date()) : null;
    await this.db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(1)');
      if (await tx.count(WorkCenter)) return;
      const working = new Set(s?.workOrders.flatMap((w) => w.ops.filter((o) => o.status === 'RUNNING').map((o) => o.centerId)));
      await tx.insert(WorkCenter, CENTERS.map(([code, name, kind, hourlyRate, x, y], position) => {
        const id = centerId(code);
        const state = id === s?.broken ? 'DOWN' : working.has(id) ? 'RUNNING' : 'IDLE';
        const stop = s?.stops.find((x1) => x1.centerId === id && !x1.to);
        return { id, code, name, kind, hourlyRate, x, y, position, state: state as WorkCenter['state'], stateSince: new Date(stop?.from ?? Date.now() - 2 * HOUR), stateNote: stop?.reason ?? null };
      }));
      await tx.insert(Routing, PRODUCTS.map((p) => ({ sku: p.sku, name: p.name, steps: p.steps.map(([name, kind, setup, run]) => ({ name, kind, setup, run })), measures: p.measures.map(([name, nominal, tolerance, unit]) => ({ name, nominal, tolerance, unit })) })));
      if (s) await this.history(tx, s);
    });
  }

  private async history(tx: EntityManager, s: Sample) {
    const rows = async <T extends object>(entity: new () => T, list: Partial<T>[]) => {
      for (let i = 0; i < list.length; i += 500) await tx.insert(entity, list.slice(i, i + 500) as never);
    };
    const r = random('production');
    const date = (t: number) => new Date(t);
    await rows(WorkOrder, s.workOrders.map((w) => ({
      id: w.id, number: w.number, sku: w.sku, itemName: w.name, qty: w.qty, good: w.good, scrap: w.scrap, status: w.status, priority: w.priority, due: dayOf(date(w.due + 12 * HOUR), 'UTC'), customer: w.customer, orderId: w.orderId, orderNumber: w.orderNumber, lineId: w.lineId,
      createdAt: date(w.created), startedAt: w.started <= s.now ? date(w.started) : null, finishedAt: w.status === 'DONE' ? date(w.finished) : null, holdReason: w.hold, estimate: w.estimate, material: w.started <= s.now ? w.material : 0,
    })));
    const ops = s.workOrders.flatMap((w) => w.ops);
    await rows(Operation, ops.map((o) => ({
      id: o.id, workOrderId: o.workOrderId, seq: o.seq, name: o.name, centerId: o.centerId, status: o.status, qty: o.qty, good: o.good, scrap: o.scrap, setupMinutes: o.setup, runMinutes: o.run, plannedStart: date(o.start), plannedEnd: date(o.plannedEnd),
      startedAt: o.start <= s.now ? date(o.start) : null, finishedAt: o.status === 'DONE' ? date(o.end) : null, loggedAt: o.start <= s.now ? date(Math.min(o.end, s.now)) : null, operator: o.start <= s.now ? o.operator : null,
    })));
    await rows(Downtime, s.stops.map((d) => ({ id: d.id, centerId: d.centerId, reason: d.reason, from: date(d.from), to: d.to ? date(d.to) : null })));

    /* The shift log: every minute and every part, by day and machine */
    const log = new Map<string, Shift>();
    const put = (center: string, day: string, part: Partial<Shift>) => log.set(`${day}|${center}`, add(log.get(`${day}|${center}`) ?? EMPTY, { ...EMPTY, ...part }));
    for (const o of ops.filter((x) => x.start <= s.now)) {
      const end = Math.min(o.end, s.now);
      const setupEnd = Math.min(end, o.start + o.setup * MINUTE);
      for (const p of perDay(o.start, setupEnd, zone())) put(o.centerId, p.day, { setup: p.minutes });
      const total = (end - setupEnd) / MINUTE;
      for (const p of perDay(setupEnd, end, zone())) {
        const share = p.minutes / total;
        put(o.centerId, p.day, { run: p.minutes, good: o.good * share, scrap: o.scrap * share, ideal: (o.good + o.scrap) * o.run * share });
      }
    }
    for (const d of s.stops) if (d.to) for (const p of perDay(d.from, d.to, zone())) put(d.centerId, p.day, { down: p.minutes });
    await rows(ShiftLog, [...log].map(([key, v]) => ({ day: key.split('|')[0], centerId: key.split('|')[1], ...v })));

    /* Quality */
    const inspections: Partial<Inspection>[] = [];
    const ncrs: Partial<Ncr>[] = [];
    for (const w of s.workOrders.filter((x) => x.started <= s.now)) {
      const product = PRODUCTS.find((p) => p.sku === w.sku) as (typeof PRODUCTS)[number];
      const fresh = s.now - w.started < 9 * HOUR;
      const blank = () => product.measures.map(([name, nominal, tolerance, unit]) => ({ name, nominal, tolerance, unit }));
      const failed = r.chance(0.05);
      const first = w.started + 1.5 * HOUR;
      inspections.push({ workOrderId: w.id, kind: 'FIRST_ARTICLE', createdAt: date(w.started), ...(fresh ? { status: 'PENDING', measures: blank() } : { status: failed ? 'FAILED' : 'PASSED', measures: measured(product, `fa:${w.id}`, failed), inspector: 'Tobias Lund', doneAt: date(first) }) });
      if (w.status === 'DONE') inspections.push({ workOrderId: w.id, kind: 'FINAL', status: 'PASSED', measures: measured(product, `final:${w.id}`, false), inspector: 'Tobias Lund', createdAt: date(w.finished - HOUR), doneAt: date(w.finished) });
      else if (!fresh) inspections.push({ workOrderId: w.id, kind: 'IN_PROCESS', status: 'PENDING', measures: blank(), createdAt: date(s.now - r.int(1, 8) * HOUR) });
      const lots = w.scrap >= Math.max(3, w.qty * 0.035);
      if (lots || (failed && !fresh)) {
        const at = lots ? Math.min(w.finished, s.now - HOUR) : first;
        // The last few with a lot of scrap have no report yet. The Quality agent will find them.
        if (lots && at > s.now - 6 * DAY) continue;
        const open = at > s.now - 5 * DAY;
        const title = failed && !lots ? `${product.measures[0][0]} out of tolerance` : r.pick(TITLES);
        ncrs.push({ workOrderId: w.id, title, detail: `Found on ${w.scrap || 1} of ${w.qty} parts.`, qty: w.scrap || 1, severity: w.scrap > 6 ? 'MAJOR' : 'MINOR', status: open ? 'OPEN' : 'CLOSED', disposition: open ? null : r.pick(['REWORK', 'SCRAP', 'SCRAP', 'USE_AS_IS'] as const), openedBy: 'Tobias Lund', openedAt: date(at), closedAt: open ? null : date(Math.min(s.now, at + r.int(4, 60) * HOUR)) });
      }
    }
    const number = <T extends object>(list: T[], key: keyof T, prefix: string, first: number) => list.sort((a, b) => Number(a[key]) - Number(b[key])).map((x, i) => ({ ...x, number: `${prefix}-${first + i}` }));
    await rows(Inspection, number(inspections, 'createdAt', 'IN', 2001));
    await rows(Ncr, number(ncrs, 'openedAt', 'NCR', 301));

    /* Maintenance */
    const tickets: Partial<Ticket>[] = [];
    for (let t = s.now - 300 * DAY; t < s.now - 4 * DAY; t += r.int(6, 13) * DAY) {
      const [title, detail] = r.pick(FAULTS);
      // Nobody wrote down yet that the second lathe keeps failing.
      const code = r.pick(CENTERS.filter(([c]) => c !== 'LT-2'))[0];
      const open = t > s.now - 14 * DAY;
      tickets.push({ centerId: centerId(code), title, detail, severity: r.pick(['LOW', 'NORMAL', 'NORMAL', 'HIGH'] as const), status: open ? 'OPEN' : 'DONE', openedBy: r.pick(['Dana Whitlock', 'Mateo Rivas']), openedAt: date(t), closedAt: open ? null : date(t + r.int(3, 70) * HOUR) });
    }
    if (s.broken) tickets.push({ centerId: s.broken, title: 'Drive belt snapped', detail: 'The spare part comes with the afternoon delivery.', severity: 'HIGH', status: 'STARTED', openedBy: 'Dana Whitlock', openedAt: date(s.now - 3.3 * HOUR) });
    await rows(Ticket, number(tickets, 'openedAt', 'MT', 401).map((t, i) => ({ ...t, id: fixedId(`ticket:${i}`) })));

    await tx.insert(Counter, [
      { name: 'WO', value: 24000 + s.workOrders.length },
      { name: 'IN', value: 2000 + inspections.length },
      { name: 'NCR', value: 300 + ncrs.length },
      { name: 'MT', value: 400 + tickets.length },
    ]);
    new Logger('Sample').log(`${s.workOrders.length} work orders are ready`);
  }
}
