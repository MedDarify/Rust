/** Every time in the app is shown on the clinics' clock, not on the clock of this computer. */
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

let zone = "UTC";

const parts = (date: Date, timeZone: string) => {
  const out: Record<string, string> = {};
  for (const { type, value } of new Intl.DateTimeFormat("en-CA", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(date)) out[type] = value;
  return out;
};

export function setZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    zone = timeZone;
  } catch {
    // This browser does not know the zone.
    zone = "UTC";
  }
}
/** How far the clinics' clock is ahead of UTC at that moment, in milliseconds. */
const ahead = (at: number) => {
  const p = parts(new Date(at), zone);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(at / MINUTE) * MINUTE;
};
/** The moment a day begins at the clinics. */
export function startOf(day: string) {
  const guess = Date.parse(`${day}T00:00:00Z`);
  const first = guess - ahead(guess);
  // Asked again, for days on which the clock changes.
  return guess - ahead(first);
}

const cache = new Map<string, Intl.DateTimeFormat>();
function show(at: string | number | Date, name: string, options: Intl.DateTimeFormatOptions) {
  const key = `${zone}|${name}`;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat("en-US", { timeZone: zone, ...options })));
  return f.format(new Date(at));
}

/** 1:40 PM */
export const clock = (at: string | number | Date) => show(at, "clock", { hour: "numeric", minute: "2-digit" });
/** Sat, Dec 26 */
export const day = (at: string | number | Date) => show(at, "day", { weekday: "short", month: "short", day: "numeric" });
/** Dec 26, 2026 */
export const date = (at: string | number | Date) => show(at, "date", { month: "short", day: "numeric", year: "numeric" });
/** Dec 26 */
export const shortDate = (at: string | number | Date) => show(at, "short", { month: "short", day: "numeric" });

/** The day on the clinics' calendar, like 2026-12-26. */
export function dayOf(at: string | number | Date) {
  const p = parts(new Date(at), zone);
  return `${p.year}-${p.month}-${p.day}`;
}
export const today = () => dayOf(Date.now());
/** Minutes since midnight at the clinics. */
export function minuteOf(at: string | number | Date) {
  const p = parts(new Date(at), zone);
  return +p.hour * 60 + +p.minute;
}

/* Calendar days are plain texts, so they never shift with a zone. */
const plain = (text: string, options: Intl.DateTimeFormatOptions) => new Date(`${text}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
export const addDays = (text: string, n: number) => new Date(Date.parse(`${text}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** 0 is Sunday. */
export const weekday = (text: string) => new Date(`${text}T00:00:00Z`).getUTCDay();
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The server counts from Monday, 1, to Sunday, 7. */
export const weekdayName = (n: number | string) => WEEKDAYS[Number(n) % 7];
const DAY_ENDS = ["day", "day", "sday", "nesday", "rsday", "day", "urday"];
export const weekdayFull = (n: number | string) => weekdayName(n) + DAY_ENDS[Number(n) % 7];
export const dayTitle = (text: string) => plain(text, { weekday: "short", month: "short", day: "numeric" });
export const dayShort = (text: string) => plain(text, { month: "short", day: "numeric" });
export const dayLong = (text: string) => plain(text, { weekday: "long", month: "long", day: "numeric" });
export const dayFull = (text: string) => plain(text, { month: "short", day: "numeric", year: "numeric" });
/** November 2026 for 2026-11. */
export const monthName = (text: string, long = true) => plain(`${text.slice(0, 7)}-01`, long ? { month: "long", year: "numeric" } : { month: "short" });
export const addMonths = (text: string, n: number) => {
  const d = new Date(`${text.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
/** The month that ended last. Its numbers don't change shape any more. */
export const lastMonth = () => addMonths(today(), -1);
/** The Monday of that week. */
export const monday = (text: string) => addDays(text, -((weekday(text) + 6) % 7));
/** 510 is 8:30 AM. */
export const minuteText = (m: number) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
/** 510 is 08:30, for an input. */
export const minuteInput = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const minuteOfInput = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
/** Whole years since that day. */
export function age(born: string, now = today()) {
  return Number(now.slice(0, 4)) - Number(born.slice(0, 4)) - (now.slice(5) < born.slice(5) ? 1 : 0);
}
/** Puts "Jan 7" for every "2027-01-07" in a text of the server. Another year is written out. */
export const readDays = (text: string) => text.replace(/\b\d{4}-\d\d-\d\d\b/g, (d) => (d.slice(0, 4) === today().slice(0, 4) ? dayShort(d) : dayFull(d)));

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
