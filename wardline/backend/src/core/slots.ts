import { addDays, at, MINUTE, weekday } from './time.js';

export type Hours = { workDays: number[]; startMinute: number; endMinute: number };
export type Busy = { startsAt: Date; minutes: number };

/** Visits start on the full hour, 20 past or 20 to. */
const STEP = 20;

export const overlaps = (a: Busy, b: Busy) => a.startsAt.getTime() < b.startsAt.getTime() + b.minutes * MINUTE && b.startsAt.getTime() < a.startsAt.getTime() + a.minutes * MINUTE;

/** Free starting times of a doctor on one day, after `now`. */
export function freeSlots(day: string, hours: Hours, busy: Busy[], minutes: number, now: Date, tz: string): Date[] {
  if (!hours.workDays.includes(weekday(day))) return [];
  const free: Date[] = [];
  for (let m = hours.startMinute; m + minutes <= hours.endMinute; m += STEP) {
    const startsAt = at(day, m, tz);
    if (startsAt > now && !busy.some((b) => overlaps(b, { startsAt, minutes }))) free.push(startsAt);
  }
  return free;
}

/** The first free time in the coming days. */
export function firstSlot(today: string, days: number, hours: Hours, busy: Busy[], minutes: number, now: Date, tz: string) {
  for (let d = 0; d <= days; d++) {
    const [slot] = freeSlots(addDays(today, d), hours, busy, minutes, now, tz);
    if (slot) return slot;
  }
  return null;
}
