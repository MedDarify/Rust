/** Days and clock times in the network's time zone. A day is written as "2026-12-26". */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const formats = new Map<string, Intl.DateTimeFormat>();
function partsOf(date: Date, tz: string) {
  let format = formats.get(tz);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    formats.set(tz, format);
  }
  const p: Record<string, string> = {};
  for (const { type, value } of format.formatToParts(date)) p[type] = value;
  return p;
}

export function isTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** How far the zone's clock is ahead of UTC at this moment, in milliseconds. */
function offset(date: Date, tz: string) {
  const p = partsOf(date, tz);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(date.getTime() / 1000) * 1000;
}

/** The same in minutes. The browser gets it, because its own time zone tables can be out of date. */
export const offsetOf = (date: Date, tz: string) => Math.round(offset(date, tz) / MINUTE);

export function dayOf(date: Date, tz: string) {
  const p = partsOf(date, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Minutes since midnight on the zone's clock. */
export function minuteOf(date: Date, tz: string) {
  const p = partsOf(date, tz);
  return +p.hour * 60 + +p.minute;
}

/** The moment when the zone's clock shows this day and minute. */
export function at(day: string, minute: number, tz: string) {
  const wall = Date.parse(`${day}T00:00:00Z`) + minute * MINUTE;
  const first = wall - offset(new Date(wall), tz);
  // Near a clock change the first guess can use the wrong offset.
  return new Date(wall - offset(new Date(first), tz));
}

export function addDays(day: string, n: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** 0 is Sunday. */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

export const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) && addDays(text, 0) === text;

/** Start and end of a day. */
export const dayRange = (day: string, tz: string) => ({ from: at(day, 0, tz), to: at(addDays(day, 1), 0, tz) });

export function clock(date: Date, tz: string) {
  return date.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
}
export function dayName(date: Date, tz: string) {
  return date.toLocaleDateString('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' });
}

/** Cuts a stretch of time at midnight, so each day gets its own minutes. */
export function perDay(from: number, to: number, tz: string) {
  const out: { day: string; minutes: number }[] = [];
  let at0 = from;
  while (at0 < to) {
    const day = dayOf(new Date(at0), tz);
    const end = Math.min(to, dayRange(day, tz).to.getTime());
    out.push({ day, minutes: (end - at0) / MINUTE });
    at0 = end;
  }
  return out;
}
