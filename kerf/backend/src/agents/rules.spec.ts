import { describe, expect, it } from 'vitest';
import type { Operation, WorkCenter, WorkOrder } from '../gen/kerf/production.js';
import type { Item } from '../gen/kerf/supply.js';
import { HOUR } from '../core/time.js';
import { buyer, estimator, maintenance, quality, scheduler } from './rules.js';

const item = (x: Partial<Item>): Item => ({ id: 'i', sku: 'S', name: 'Screw', kind: 'PART', unit: 'pcs', cost: 10, onHand: 0, reserved: 0, held: 0, onOrder: 0, reorderAt: 100, reorderQty: 500, bin: '', supplierId: 's', supplier: 'Bolts', leadDays: 5, level: 'LOW', daysLeft: 2, ...x });

describe('the buyer', () => {
  it('puts everything from one supplier on one order', () => {
    const [d, ...rest] = buyer([item({}), item({ id: 'j', name: 'Nut', onHand: 90 }), item({ id: 'k', onHand: 90, onOrder: 500 })]);
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ title: 'Order 2 items from Bolts', amount: 100_00, action: { type: 'purchase', supplierId: 's', lines: [{ itemId: 'i', qty: 500 }, { itemId: 'j', qty: 500 }] } });
    expect(d.reason).toContain('It will run out before that.');
  });
  it('is quiet when enough is there or on its way', () => {
    expect(buyer([item({ onHand: 100 }), item({ onOrder: 100 }), item({ supplierId: null })])).toEqual([]);
  });
});

const now = Date.parse('2026-12-26T08:00:00Z');
const at = (h: number) => new Date(now + h * HOUR).toISOString();
const center = (id: string, state = 'IDLE') => ({ id, name: id.toUpperCase(), kind: 'MILL', state, stateNote: null, hourlyRate: 60_00 }) as WorkCenter;
const op = (x: Partial<Operation>) => ({ id: 'o1', workOrderId: 'w1', number: 'WO-1', seq: 10, name: 'Mill', centerId: 'a', status: 'READY', plannedMinutes: 120, plannedStart: at(10), plannedEnd: at(12), ...x }) as Operation;
const order = (x: Partial<WorkOrder>) => ({ id: 'w1', number: 'WO-1', itemName: 'Part', status: 'RELEASED', due: '2026-12-26', late: true, customer: '', qty: 100, scrap: 0, ...x }) as WorkOrder;

describe('the scheduler', () => {
  it('moves a late step to a machine that is free earlier', () => {
    const [d] = scheduler([order({})], [op({}), op({ id: 'o2', workOrderId: 'w2', centerId: 'b', status: 'RUNNING', plannedStart: at(-1), plannedEnd: at(2) })], [center('a'), center('b')], now, 'UTC');
    expect(d.action).toEqual({ type: 'move', operationId: 'o1', centerId: 'b', start: at(2) });
  });
  it('waits for the step before', () => {
    const [d] = scheduler([order({})], [op({ id: 'o0', seq: 5, centerId: 'x', status: 'RUNNING', plannedEnd: at(4) }), op({})], [center('a'), center('b')], now, 'UTC');
    expect(d.action).toMatchObject({ start: at(4) });
  });
  it('leaves what is on time, on hold, or gains little', () => {
    const ops = [op({ plannedStart: at(1), plannedEnd: at(3) })];
    const centers = [center('a'), center('b')];
    expect(scheduler([order({})], ops, centers, now, 'UTC')).toEqual([]);
    expect(scheduler([order({ late: false })], [op({})], centers, now, 'UTC')).toEqual([]);
    expect(scheduler([order({ status: 'HOLD' })], [op({})], centers, now, 'UTC')).toEqual([]);
    expect(scheduler([order({ late: false })], ops, [center('a', 'DOWN'), center('b')], now, 'UTC')).toHaveLength(1);
  });
});

it('the quality agent asks about scrap nobody explained', () => {
  const orders = [order({ scrap: 6 }), order({ id: 'w2', scrap: 6 }), order({ id: 'w3', scrap: 2 })];
  const drafts = quality(orders, [{ workOrderId: 'w2' } as never]);
  expect(drafts.map((d) => d.key)).toEqual(['ncr:w1']);
  expect(drafts[0].action).toMatchObject({ severity: 'MAJOR', qty: 6 });
});

it('the maintenance agent counts stops', () => {
  const stops = Array.from({ length: 12 }, (_, i) => ({ id: String(i), reason: i % 3 ? 'Sensor alarm' : 'Coolant leak', from: at(-24 * i - 5), to: at(-24 * i), minutes: 300 }));
  const machine = { center: center('a'), queue: [], downtimes: stops, tickets: [], days: [] };
  expect(maintenance([machine], now)[0].action).toMatchObject({ type: 'ticket', title: 'Sensor alarm', severity: 'HIGH' });
  expect(maintenance([{ ...machine, tickets: [{ status: 'OPEN' } as never] }], now)).toEqual([]);
  expect(maintenance([{ ...machine, downtimes: stops.slice(0, 4) }], now)).toEqual([]);
});

it('the estimator raises a price that no longer covers the cost', () => {
  const money = (total: number) => ({ material: 0, labor: 0, machine: 0, overhead: 0, total });
  const jobs = Array.from({ length: 4 }, () => ({ itemName: 'Part', status: 'DONE', qty: 10, estimate: money(600_00), actual: money(780_00) }) as never);
  const products = [{ sku: 'P', name: 'Part', price: 100_00 }];
  expect(estimator(jobs, products)[0].action).toEqual({ type: 'price', sku: 'P', price: 130_00 });
  expect(estimator(jobs.slice(0, 3), products)).toEqual([]);
});
