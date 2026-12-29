import { describe, expect, it } from 'vitest';
import * as agents from './agents.js';
import { appealDraft, bucketOf, canDeny, canMoveClaim } from './claims.js';
import { flagOf, labTest } from './labs.js';
import { AREAS, can, MATRIX } from './permissions.js';
import { random } from './random.js';
import { checkPassword, hashPassword, hashToken, newToken } from './secrets.js';
import { firstSlot, freeSlots } from './slots.js';
import { addDays, at, DAY, dayOf, dayRange, HOUR, isDay, isTimezone, minuteOf, offsetOf, weekday } from './time.js';
import { canMove, stamps } from './visits.js';

const tz = 'UTC';
const now = new Date('2026-12-26T09:10:00Z'); // a Saturday
const hours = { workDays: [1, 6], startMinute: 9 * 60, endMinute: 11 * 60 };

describe('time', () => {
  it('knows which day it is in another zone', () => {
    expect(dayOf(new Date('2026-12-26T02:00:00Z'), 'America/New_York')).toBe('2026-12-25');
    expect(minuteOf(new Date('2026-12-26T02:30:00Z'), 'America/New_York')).toBe(21 * 60 + 30);
  });
  it('knows how far a zone is ahead', () => {
    expect(offsetOf(new Date('2026-07-01T00:00:00Z'), 'Asia/Kolkata')).toBe(330);
    expect(offsetOf(new Date('2026-12-01T00:00:00Z'), 'America/New_York')).toBe(-300);
  });
  it('turns a clock time into a moment, also around a clock change', () => {
    expect(at('2026-07-01', 480, 'America/New_York').toISOString()).toBe('2026-07-01T12:00:00.000Z');
    expect(at('2026-12-01', 480, 'America/New_York').toISOString()).toBe('2026-12-01T13:00:00.000Z');
    const { from, to } = dayRange('2026-03-08', 'America/New_York');
    expect((to.getTime() - from.getTime()) / HOUR).toBe(23);
  });
  it('reads days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(weekday('2026-12-26')).toBe(6);
    expect([isDay('2026-02-30'), isDay('2026-2-3'), isDay('2026-02-28')]).toEqual([false, false, true]);
    expect([isTimezone('Europe/Paris'), isTimezone('Mars/Base')]).toEqual([true, false]);
  });
});

describe('free times', () => {
  it('skips the past, busy times and days off', () => {
    const busy = [{ startsAt: new Date('2026-12-26T09:40:00Z'), minutes: 40 }];
    expect(freeSlots('2026-12-26', hours, busy, 20, now, tz).map((d) => d.toISOString().slice(11, 16))).toEqual(['09:20', '10:20', '10:40']);
    expect(freeSlots('2026-12-27', hours, [], 20, now, tz)).toEqual([]);
  });
  it('does not run past closing time', () => {
    expect(freeSlots('2026-12-28', hours, [], 60, now, tz).at(-1)?.toISOString()).toBe('2026-12-28T10:00:00.000Z');
  });
  it('finds the first one in the coming days', () => {
    const full = [{ startsAt: new Date('2026-12-26T09:00:00Z'), minutes: 120 }];
    expect(firstSlot('2026-12-26', 5, hours, full, 20, now, tz)?.toISOString()).toBe('2026-12-28T09:00:00.000Z');
    expect(firstSlot('2026-12-26', 1, hours, full, 20, now, tz)).toBeNull();
  });
});

describe('visits', () => {
  it('moves only one step at a time', () => {
    expect(canMove('CONFIRMED', 'CHECKED_IN')).toBe(true);
    expect(canMove('BOOKED', 'DONE')).toBe(false);
    expect(canMove('DONE', 'IN_VISIT')).toBe(false);
  });
  it('clears a time when it goes back', () => {
    expect(stamps('CHECKED_IN', 'IN_VISIT', now)).toEqual({ visitAt: now });
    expect(stamps('IN_VISIT', 'CHECKED_IN', now)).toEqual({ visitAt: null });
  });
});

describe('claims', () => {
  it('has a fixed path', () => {
    expect(canMoveClaim('DENIED', 'APPEALED')).toBe(true);
    expect(canMoveClaim('DRAFT', 'PAID')).toBe(false);
    expect(canMoveClaim('PAID', 'DENIED')).toBe(false);
  });
  it('knows that nobody refuses a patient who pays alone', () => {
    expect([canDeny('Self-pay'), canDeny('Public plan')]).toEqual([false, true]);
  });
  it('groups by age', () => {
    const ago = (d: number) => new Date(now.getTime() - d * DAY);
    expect([0, 30, 31, 60, 61, 90, 91].map((d) => bucketOf(ago(d), now))).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });
  it('writes an appeal with the facts of the claim', () => {
    const text = appealDraft({ reason: 'Filed too late', service: 'Consult', number: 'CLM-1', day: 'Dec 1', amount: '$188' });
    expect(text).toContain('CLM-1');
    expect(text).toContain('filing window');
  });
});

describe('labs', () => {
  it('flags values outside the range', () => {
    const t = labTest('Potassium');
    expect([flagOf(t, 3.4), flagOf(t, 3.5), flagOf(t, 5.1), flagOf(t, 5.2)]).toEqual(['low', 'normal', 'normal', 'high']);
  });
});

describe('permissions', () => {
  it('keeps medical data from people who do not need it', () => {
    for (const role of ['OPS', 'FRONT_DESK', 'BILLING', 'EXECUTIVE'] as const) expect(can(role, 'clinical')).toBe(false);
    expect(can('BILLING', 'contacts')).toBe(false);
  });
  it('lets only admins change settings', () => {
    expect(Object.keys(MATRIX).filter((r) => can(r as keyof typeof MATRIX, 'admin', 'edit'))).toEqual(['ADMIN']);
  });
  it('covers every area', () => {
    for (const r of Object.values(MATRIX)) expect(Object.keys(r)).toEqual([...AREAS]);
  });
});

describe('secrets', () => {
  it('checks passwords', async () => {
    const stored = await hashPassword('correct horse');
    expect(stored).not.toContain('correct');
    expect(await checkPassword('correct horse', stored)).toBe(true);
    expect(await checkPassword('wrong horse', stored)).toBe(false);
  });
  it('makes different tokens', () => {
    const t = newToken();
    expect(t).not.toBe(newToken());
    expect(hashToken(t)).toHaveLength(64);
  });
});

it('gives the same random numbers for the same seed', () => {
  const a = random('x');
  const b = random('x');
  expect([a.next(), a.int(1, 9)]).toEqual([b.next(), b.int(1, 9)]);
});

describe('scheduling agent', () => {
  const doctor = { ...hours, id: 'd1', name: 'Dr A', departmentId: 'card', busy: [] };
  const wait = (id: string, urgent: boolean, days: number, doctorId: string | null = null) => ({ id, patient: id, departmentId: 'card', department: 'Cardiology', doctorId, kind: 'Follow-up', urgent, since: new Date(now.getTime() - days * DAY) });
  it('takes urgent people first, then the longest wait, and never the same time twice', () => {
    const out = agents.scheduling([wait('short', false, 2), wait('long', false, 9), wait('urgent', true, 1)], [doctor], 5, now, tz);
    expect(out.map((d) => (d.action as { waitlistId: string }).waitlistId)).toEqual(['urgent', 'long', 'short']);
    expect(new Set(out.map((d) => (d.action as { startsAt: string }).startsAt)).size).toBe(3);
  });
  it('waits for the doctor somebody asked for', () => {
    expect(agents.scheduling([wait('a', false, 2, 'other')], [doctor], 5, now, tz)).toEqual([]);
  });
});

describe('reminders agent', () => {
  it('stays inside its limit', () => {
    const list = Array.from({ length: 8 }, (_, i) => ({ id: String(i), patient: 'P', startsAt: new Date(now.getTime() + DAY + i * HOUR), department: 'Cardiology' }));
    const [d] = agents.reminders(list, 5, 4, now, tz);
    expect((d.action as { appointmentIds: string[] }).appointmentIds).toEqual(['0', '1', '2', '3', '4']);
    expect(agents.reminders([], 5, 4, now, tz)).toEqual([]);
  });
});

describe('claims agent', () => {
  const claim = (id: string, dollars: number, days: number) => ({ id, number: 1, patient: 'P', payer: 'X', service: 'Consult', amountCents: dollars * 100, reason: 'Filed too late', serviceAt: now, appealBy: new Date(now.getTime() + days * DAY) });
  it('skips small and expired claims and starts with the closest deadline', () => {
    const out = agents.claims([claim('later', 300, 20), claim('small', 50, 3), claim('soon', 200, 4), claim('gone', 900, -1)], [], 100, now, tz);
    expect(out.map((d) => (d.action as { claimId: string }).claimId)).toEqual(['soon', 'later']);
  });
});

describe('billing agent', () => {
  it('leaves fresh visits alone', () => {
    const c = (id: string, days: number) => ({ id, department: 'A', amountCents: 10_000, serviceAt: new Date(now.getTime() - days * DAY) });
    const [d] = agents.billing([c('old', 5), c('new', 1)], 3, now, tz);
    expect(d.action).toEqual({ type: 'submit', claimIds: ['old'] });
    expect(agents.billing([c('new', 1)], 3, now, tz)).toEqual([]);
  });
});

describe('workforce agent', () => {
  const shift = (from: number, length = 12) => ({ startsAt: new Date(now.getTime() + from * HOUR), endsAt: new Date(now.getTime() + (from + length) * HOUR) });
  const nurse = (id: string, unitId: string, shifts: ReturnType<typeof shift>[] = []) => ({ id, name: id, unitId, hourlyCents: 4000, maxHours: 48, shifts });
  const slot = { unitId: 'w', ...shift(10), label: 'Night', scheduled: 1 };
  const ward = { id: 'w', name: '4 West', patients: 17, ratio: 8 };
  it('needs one nurse for each full or started group', () => {
    expect([agents.nursesNeeded(16, 8), agents.nursesNeeded(17, 8), agents.nursesNeeded(0, 8)]).toEqual([2, 3, 1]);
  });
  it('keeps rest and weekly hours', () => {
    expect(agents.canWork(nurse('a', 'w', [shift(-4)]), slot, 48)).toBe('rest');
    expect(agents.canWork(nurse('a', 'w', [shift(-36), shift(-60), shift(-84), shift(-108)]), slot, 48)).toBe('hours');
    expect(agents.canWork(nurse('a', 'w', [shift(-36)]), slot, 48)).toBe('ok');
  });
  it('also counts the shifts that are planned after it', () => {
    const later = [40, 64, 88, 112].map((h) => shift(h));
    expect(agents.canWork(nurse('a', 'w', later), slot, 48)).toBe('hours');
    expect(agents.canWork(nurse('a', 'w', later.slice(1)), slot, 48)).toBe('ok');
  });
  it('picks someone from the ward before anyone else', () => {
    const [d] = agents.workforce([slot], [ward], [nurse('other', 'x'), nurse('own', 'w', [shift(-36)])], 48, now, tz);
    expect((d.action as { staffId: string }).staffId).toBe('own');
    expect(d.costCents).toBe(48_000);
  });
  it('says nothing when there are enough nurses', () => {
    expect(agents.workforce([{ ...slot, scheduled: 3 }], [ward], [nurse('own', 'w')], 48, now, tz)).toEqual([]);
  });
});

describe('beds agent', () => {
  const bed = (id: string, min: number, first = false) => ({ id, label: id, since: new Date(now.getTime() - min * 60_000), first });
  it('picks the bed that waited longest on the fullest ward', () => {
    const out = agents.beds([{ id: 'a', name: 'A', total: 10, taken: 9, free: 0, cleaning: [bed('new', 5), bed('old', 40)] }, { id: 'b', name: 'B', total: 10, taken: 5, free: 4, cleaning: [bed('x', 90)] }], 80, now);
    expect(out.map((d) => d.action)).toEqual([{ type: 'clean', bedId: 'old' }]);
  });
  it('does nothing when a bed is already first', () => {
    expect(agents.beds([{ id: 'a', name: 'A', total: 10, taken: 9, free: 0, cleaning: [bed('a', 5, true)] }], 80, now)).toEqual([]);
  });
});
