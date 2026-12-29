import type { Schedule } from '../views.js';
import { addDays, at, dayOf, HOUR, weekday } from './time.js';

/** The next moment an agent has to start, on the workspace's clock. */
export function nextRun(s: Schedule, after: Date, tz: string): Date | null {
  if (s.every === 'MANUAL') return null;
  if (s.every === 'HOUR') return new Date((Math.floor(after.getTime() / HOUR) + 1) * HOUR);
  const [h, m] = s.at.split(':').map(Number);
  const today = dayOf(after, tz);
  for (let i = 0; i <= 8; i++) {
    const day = addDays(today, i);
    if (s.every === 'WEEK' && weekday(day) !== s.weekday) continue;
    const moment = at(day, h * 60 + m, tz);
    if (moment > after) return moment;
  }
  return null;
}
