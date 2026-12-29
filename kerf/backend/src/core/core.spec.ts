import { describe, expect, it } from 'vitest';
import { AREAS, can, MATRIX, ROLES } from './access.js';
import { jobCost, plannedMinutes } from './cost.js';
import { ageOf, invoiceStatus, marginOf, priceFor } from './money.js';
import { add, EMPTY, oee } from './oee.js';
import { inside, verdict } from './quality.js';
import { firstGap, plan, roll } from './schedule.js';
import { checkPassword, hashPassword } from './secrets.js';
import { daysLeft, level, takeOldest, toOrder } from './stock.js';
import { DAY, HOUR, perDay } from './time.js';

describe('OEE', () => {
  it('multiplies availability, performance and quality', () => {
    const r = oee({ run: 400, down: 60, setup: 40, ideal: 360, good: 95, scrap: 5 });
    expect(r.availability).toBeCloseTo(0.8);
    expect(r.performance).toBeCloseTo(0.9);
    expect(r.quality).toBeCloseTo(0.95);
    expect(r.oee).toBeCloseTo(0.8 * 0.9 * 0.95);
  });
  it('is zero without work, never more than one', () => {
    expect(oee(EMPTY).oee).toBe(0);
    expect(oee({ ...EMPTY, run: 10, ideal: 20, good: 5 }).oee).toBe(1);
  });
  it('adds every number of two shifts, so a week is the sum of its days', () => {
    const a = { run: 1, down: 2, setup: 3, ideal: 4, good: 5, scrap: 6 };
    const b = { run: 10, down: 20, setup: 30, ideal: 40, good: 50, scrap: 60 };
    expect(add(a, b)).toEqual({ run: 11, down: 22, setup: 33, ideal: 44, good: 55, scrap: 66 });
    expect(add(EMPTY, a)).toEqual(a);
  });
});

describe('job cost', () => {
  it('adds people, machines and overhead to the material', () => {
    // One hour: 38 dollars for the person, 60 for the machine, and 18% of both.
    expect(jobCost(100_00, [{ minutes: plannedMinutes(30, 3, 10), hourlyRate: 60_00 }])).toEqual({ material: 100_00, labor: 38_00, machine: 60_00, overhead: 17_64, total: 215_64 });
  });
  it('makes a price that keeps the margin', () => {
    expect(priceFor(65_10, 0.35)).toBe(101_00);
    expect(marginOf(100, 65)).toBeCloseTo(0.35);
    expect(marginOf(0, 65)).toBe(0);
  });
});

describe('the plan', () => {
  it('finds the first gap that is long enough', () => {
    const busy = [{ start: 10, end: 20 }, { start: 25, end: 40 }];
    expect(firstGap(busy, 0, 10)).toBe(0);
    expect(firstGap(busy, 5, 5)).toBe(5);
    expect(firstGap(busy, 5, 6)).toBe(40);
    expect(firstGap(busy, 12, 5)).toBe(20);
  });
  it('puts steps one after the other on the machine that is free first', () => {
    const machines = new Map([['MILL', [{ id: 'a', busy: [{ start: 0, end: 50 }] }, { id: 'b', busy: [{ start: 0, end: 30 }] }]], ['PAINT', [{ id: 'p', busy: [] }]]]);
    expect(plan([{ kind: 'MILL', length: 20 }, { kind: 'PAINT', length: 5 }], machines, 0)).toEqual([{ machine: 'b', start: 30, end: 50 }, { machine: 'p', start: 50, end: 55 }]);
    expect(() => plan([{ kind: 'LASER', length: 1 }], machines, 0)).toThrow('no machine');
  });
  it('moves what should have begun, and pushes the steps behind it', () => {
    const at = (h: number) => h * HOUR;
    const all = [
      { id: '1', machine: 'a', job: 'x', seq: 10, start: at(0), end: at(4), running: true },
      { id: '2', machine: 'a', job: 'y', seq: 10, start: at(2), end: at(5), running: false },
      { id: '3', machine: 'b', job: 'y', seq: 20, start: at(5), end: at(6), running: false },
      { id: '4', machine: 'b', job: 'z', seq: 10, start: at(20), end: at(21), running: false },
    ];
    expect(roll(all, at(3))).toEqual([{ id: '2', start: at(4), end: at(7) }, { id: '3', start: at(7), end: at(8) }]);
  });
});

describe('stock', () => {
  it('knows when it is low', () => {
    const shelf = { onHand: 100, reserved: 30, held: 10, reorderAt: 50 };
    expect(level(shelf)).toBe('OK');
    expect(level({ ...shelf, reserved: 45 })).toBe('LOW');
    expect(level({ ...shelf, reserved: 90 })).toBe('OUT');
    expect(level({ ...shelf, reserved: 100, reorderAt: 0 })).toBe('LOW');
    expect(daysLeft(60, 120, 60)).toBe(30);
    expect(daysLeft(60, 0, 60)).toBeNull();
  });
  it('orders whole packs', () => {
    expect(toOrder(40, 0, 50, 100)).toBe(100);
    expect(toOrder(40, 20, 50, 100)).toBe(0);
    expect(toOrder(0, 0, 250, 100)).toBe(300);
  });
  it('takes the oldest lot first, or nothing', () => {
    const lots = [{ id: 'old', qty: 5 }, { id: 'new', qty: 10 }];
    expect(takeOldest(lots, 8)).toEqual([{ lotId: 'old', qty: 5 }, { lotId: 'new', qty: 3 }]);
    expect(takeOldest(lots, 16)).toBeNull();
  });
});

describe('quality', () => {
  it('allows the edge of the tolerance', () => {
    expect(inside({ nominal: 10, tolerance: 0.1, value: 10.1 })).toBe(true);
    expect(inside({ nominal: 10, tolerance: 0.1, value: 10.11 })).toBe(false);
    expect(verdict([{ nominal: 1, tolerance: 1, value: 1 }, { nominal: 1, tolerance: 0, value: null }])).toBe('FAILED');
    expect(verdict([])).toBe('FAILED');
  });
});

describe('invoices', () => {
  it('are late the day after', () => {
    expect(invoiceStatus(100, 0, '2026-12-26', '2026-12-26')).toBe('OPEN');
    expect(invoiceStatus(100, 40, '2026-12-26', '2026-12-26')).toBe('PARTIAL');
    expect(invoiceStatus(100, 40, '2026-12-25', '2026-12-26')).toBe('OVERDUE');
    expect(invoiceStatus(100, 100, '2026-12-25', '2026-12-26')).toBe('PAID');
    expect([0, 1, 31, 61].map(ageOf)).toEqual(['Not due', '1–30 days', '31–60 days', 'Over 60 days']);
  });
});

describe('roles', () => {
  it('have a level for every area', () => {
    for (const role of ROLES) for (const area of AREAS) expect(['none', 'view', 'edit'], `${role} ${area}`).toContain(MATRIX[role][area]);
    expect(can('BUYER', 'purchasing', 'edit')).toBe(true);
    expect(can('OPERATOR', 'finance')).toBe(false);
    expect(can('NOBODY', 'floor')).toBe(false);
  });
});

describe('time', () => {
  it('cuts a shift at midnight', () => {
    const from = Date.parse('2026-12-26T23:00:00-06:00');
    expect(perDay(from, from + 3 * HOUR, 'America/Chicago')).toEqual([{ day: '2026-12-26', minutes: 60 }, { day: '2026-12-27', minutes: 120 }]);
    expect(perDay(from, from + 2 * DAY, 'UTC').reduce((t, d) => t + d.minutes, 0)).toBe(2880);
  });
});

it('passwords are checked against a salted hash', async () => {
  const stored = await hashPassword('correct horse');
  expect(stored).not.toContain('correct');
  expect(await checkPassword('correct horse', stored)).toBe(true);
  expect(await checkPassword('wrong horse', stored)).toBe(false);
});
