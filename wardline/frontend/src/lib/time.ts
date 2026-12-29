/**
 * Every time in the app is shown on the hospital's clock, not on the clock of this computer.
 * The server also says how far its clock is ahead of UTC. When this browser's time zone tables
 * are older than the server's, they disagree, and then the server's number is used.
 */
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

let zone = "UTC";
let shift = 0;

const parts = (date: Date, timeZone: string) => {
  const out: Record<string, string> = {};
  for (const { type, value } of new Intl.DateTimeFormat("en-CA", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(date)) out[type] = value;
  return out;
};
const offsetIn = (date: Date, timeZone: string) => {
  const p = parts(date, timeZone);
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(date.getTime() / MINUTE) * MINUTE) / MINUTE);
};

export function setZone(timeZone: string, serverOffset: number, now = new Date()) {
  try {
    zone = timeZone;
    shift = (serverOffset - offsetIn(now, timeZone)) * MINUTE;
  } catch {
    // This browser does not know the zone at all.
    zone = "UTC";
    shift = serverOffset * MINUTE;
  }
}

const cache = new Map<string, Intl.DateTimeFormat>();
function show(at: string | number | Date, name: string, options: Intl.DateTimeFormatOptions) {
  const key = `${zone}|${name}`;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat("en-US", { timeZone: zone, ...options })));
  return f.format(new Date(new Date(at).getTime() + shift));
}

/** 1:40 PM */
export const clock = (at: string | number | Date) => show(at, "clock", { hour: "numeric", minute: "2-digit" });
/** Sat, Dec 26 */
export const day = (at: string | number | Date) => show(at, "day", { weekday: "short", month: "short", day: "numeric" });
/** Dec 26, 2026 */
export const date = (at: string | number | Date) => show(at, "date", { month: "short", day: "numeric", year: "numeric" });
/** Dec 26 */
export const shortDate = (at: string | number | Date) => show(at, "short", { month: "short", day: "numeric" });

/** The day on the hospital's calendar, like 2026-12-26. */
export function dayOf(at: string | number | Date) {
  const p = parts(new Date(new Date(at).getTime() + shift), zone);
  return `${p.year}-${p.month}-${p.day}`;
}
export const today = () => dayOf(Date.now());
/** Minutes since midnight at the hospital. */
export function minuteOf(at: string | number | Date) {
  const p = parts(new Date(new Date(at).getTime() + shift), zone);
  return +p.hour * 60 + +p.minute;
}

/* Calendar days are plain texts, so they never shift with a zone. */
const plain = (text: string, options: Intl.DateTimeFormatOptions) => new Date(`${text}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
export const addDays = (text: string, n: number) => new Date(Date.parse(`${text}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** 0 is Sunday. */
export const weekday = (text: string) => new Date(`${text}T00:00:00Z`).getUTCDay();
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const longDay = (text: string) => plain(text, { weekday: "long", month: "long", day: "numeric" });
export const dayTitle = (text: string) => plain(text, { weekday: "short", month: "short", day: "numeric" });
export const dayShort = (text: string) => plain(text, { month: "short", day: "numeric" });
export const birthday = (text: string) => plain(text, { month: "short", day: "numeric", year: "numeric" });
/** Monday of the week this day is in. */
export const weekStart = (text: string) => addDays(text, -((weekday(text) + 6) % 7));

/** 8:30 AM from minutes since midnight. */
export function minuteText(minute: number) {
  const h = Math.floor(minute / 60) % 24;
  return `${h % 12 || 12}:${String(minute % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
/** 8 AM */
export const hourText = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? "AM" : "PM"}`;

/** "5 min ago", "in 3 h", then a date. */
export function ago(at: string | number | Date, now = Date.now()) {
  const ms = now - new Date(at).getTime();
  const past = ms >= 0;
  const m = Math.round(Math.abs(ms) / MINUTE);
  const say = (text: string) => (past ? `${text} ago` : `in ${text}`);
  if (m < 1) return "just now";
  if (m < 60) return say(`${m} min`);
  if (m < 24 * 60) return say(`${Math.round(m / 60)} h`);
  if (m < 8 * 24 * 60) return say(`${Math.round(m / 1440)} d`);
  return shortDate(at);
}
/** 1 h 20 min */
export function length(ms: number) {
  const m = Math.max(0, Math.round(ms / MINUTE));
  if (m < 60) return `${m} min`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
  return `${Math.round(m / 1440)} days`;
}
