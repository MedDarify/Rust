import type { Hours, Slot } from '../shared/events.js';
import { addDays, at, dayOf, HOUR, MINUTE, minuteOf, weekday } from './time.js';

export const VISIT_MINUTES = 45;
export type Busy = { start: Date; end: Date };

export function isOpen(when: Date, hours: Hours, tz: string) {
  const day = hours[weekday(dayOf(when, tz))];
  const minute = minuteOf(when, tz);
  return !!day && minute >= day.from && minute < day.to;
}

/** "10 AM", "2:30 PM" */
export function hourName(minute: number) {
  const hour = Math.floor(minute / 60) % 24;
  return `${hour % 12 || 12}${minute % 60 ? `:${String(minute % 60).padStart(2, '0')}` : ''} ${hour < 12 ? 'AM' : 'PM'}`;
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "tomorrow at 10 AM", "Thursday at 2 PM", "January 14 at 9 AM" */
export function slotName(when: Date, now: Date, tz: string) {
  const [day, today] = [dayOf(when, tz), dayOf(now, tz)];
  const far = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  const name = far === 0 ? 'today' : far === 1 ? 'tomorrow' : far > 1 && far < 7 ? DAYS[weekday(day)] : when.toLocaleDateString('en-US', { timeZone: tz, month: 'long', day: 'numeric' });
  return `${name} at ${hourName(minuteOf(when, tz))}`;
}

export const overlaps = (a: Busy, b: Busy) => a.start < b.end && b.start < a.end;

/** The next free times: one in the morning and one in the afternoon of each open day, never sooner than three hours from now. */
export function freeSlots(now: Date, hours: Hours, tz: string, busy: Busy[], count = 3): Slot[] {
  const out: Slot[] = [];
  const first = dayOf(now, tz);
  for (let n = 0; n < 21 && out.length < count; n++) {
    const day = addDays(first, n);
    const open = hours[weekday(day)];
    if (!open) continue;
    for (const [from, to] of [[open.from, Math.min(open.to, 720)], [Math.max(open.from, 720), open.to]]) {
      // A visit starts on the full hour, and leaves half an hour for the way.
      for (let minute = Math.ceil(from / 60) * 60; minute + VISIT_MINUTES <= to; minute += 60) {
        const start = at(day, minute, tz);
        const end = new Date(start.getTime() + VISIT_MINUTES * MINUTE);
        const way = { start: new Date(start.getTime() - 30 * MINUTE), end: new Date(end.getTime() + 30 * MINUTE) };
        if (start.getTime() < now.getTime() + 3 * HOUR || busy.some((b) => overlaps(way, b))) continue;
        out.push({ start: start.toISOString(), label: slotName(start, now, tz) });
        break;
      }
      if (out.length >= count) break;
    }
  }
  return out;
}

/** Texts and emails only go out inside these hours. Gives the moment when it is allowed: now, or the next morning. */
export function allowedAt(when: Date, rules: { from: number; to: number }, tz: string) {
  const minute = minuteOf(when, tz);
  if (minute >= rules.from && minute < rules.to) return when;
  const day = dayOf(when, tz);
  return at(minute < rules.from ? day : addDays(day, 1), rules.from, tz);
}
