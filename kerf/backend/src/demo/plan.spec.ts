import { describe, expect, it } from 'vitest';
import { DAY } from '../core/time.js';
import { sample } from './plan.js';

const clock = new Date('2026-12-26T15:30:00Z');
const s = sample(clock);

describe('the sample factory', () => {
  it('is the same every time, so the services agree about it', () => {
    expect(sample(clock).workOrders.map((w) => [w.id, w.number, w.status])).toEqual(s.workOrders.map((w) => [w.id, w.number, w.status]));
  });
  it('never has two jobs on one machine at the same time', () => {
    const ops = s.workOrders.flatMap((w) => w.ops).sort((a, b) => a.start - b.start);
    const free = new Map<string, number>();
    for (const o of ops) {
      expect(o.start).toBeGreaterThanOrEqual((free.get(o.centerId) ?? 0) - 1);
      free.set(o.centerId, o.end);
    }
  });
  it('never takes more from a shelf than what lies there', () => {
    expect(s.movements.every((m) => m.balance >= 0)).toBe(true);
    for (const i of s.items) expect(s.lots.filter((l) => l.itemId === i.id).reduce((sum, l) => sum + l.qty, 0)).toBeCloseTo(i.onHand, 1);
  });
  it('has something of everything today', () => {
    const count = (status: string) => s.workOrders.filter((w) => w.status === status).length;
    for (const status of ['PLANNED', 'RELEASED', 'RUNNING', 'HOLD']) expect(count(status), status).toBeGreaterThan(0);
    expect(count('DONE')).toBeGreaterThan(250);
    expect(s.broken).not.toBeNull();
    expect(s.items.some((i) => i.supplier !== null && i.onHand < i.reorderAt)).toBe(true);
    expect(s.invoices.some((i) => i.due < s.now && !i.payments.length)).toBe(true);
    const late = s.workOrders.filter((w) => w.status === 'DONE' && w.finished > w.due + DAY).length / count('DONE');
    expect(late).toBeGreaterThan(0.02);
    expect(late).toBeLessThan(0.25);
  });
});
