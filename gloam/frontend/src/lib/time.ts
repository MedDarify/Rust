/** Every time in the app is shown on the workspace's clock, not on the clock of this computer. */
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export type Moment = string | number | Date;
let zone = "UTC";

/**
 * `ahead` is how many minutes the server's clock in this zone is ahead of UTC now. Countries change their rules,
 * and an old browser may not know it yet. Then the server is right, so that agents start when the page says so.
 */
export function setZone(timeZone: string, ahead?: number) {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone });
    zone = timeZone;
  } catch {
    zone = "UTC"; // this browser does not know the zone
  }
  if (ahead === undefined || ahead % 60) return;
  const p = parts(Date.now());
  const own = Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Date.now()) / MINUTE);
  if (Math.abs(own - ahead) > 1) zone = ahead ? `Etc/GMT${ahead > 0 ? "-" : "+"}${Math.abs(ahead) / 60}` : "UTC";
}

const parts = (at: Moment) => {
  const out: Record<string, string> = {};
  for (const { type, value } of new Intl.DateTimeFormat("en-CA", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(at))) out[type] = value;
  return out;
};

const cache = new Map<string, Intl.DateTimeFormat>();
function show(at: Moment, name: string, options: Intl.DateTimeFormatOptions) {
  const key = `${zone}|${name}`;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...options })));
  return f.format(new Date(at));
}

/** 14:05 */
export const clock = (at: Moment) => show(at, "clock", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** Sat 26 Dec */
export const day = (at: Moment) => show(at, "day", { weekday: "short", month: "short", day: "numeric" }).replace(",", "");
/** Saturday 26 December */
export const dayLong = (at: Moment) => show(at, "long", { weekday: "long", month: "long", day: "numeric" }).replace(",", "");
/** 26 Dec 2026 */
export const date = (at: Moment) => show(at, "date", { month: "short", day: "numeric", year: "numeric" });
/** 26 Dec */
export const shortDate = (at: Moment) => show(at, "short", { month: "short", day: "numeric" });

/** The day on the workspace's calendar, like 2026-12-26. */
export const dayOf = (at: Moment) => {
  const p = parts(at);
  return `${p.year}-${p.month}-${p.day}`;
};
export const hourOf = (at: Moment) => Number(parts(at).hour);
export const today = () => dayOf(Date.now());
export const addDays = (text: string, n: number) => new Date(Date.parse(`${text}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** 26 Dec for 2026-12-26, whatever the zone. */
export const plainDay = (text: string, options?: Intl.DateTimeFormatOptions) => new Date(`${text.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...(options ?? { month: "short", day: "numeric" }) }).replace(",", "");

/** The time, and the day too when it is not today. */
export function when(at: Moment, now: Moment = Date.now()) {
  const d = dayOf(at);
  if (d === dayOf(now)) return clock(at);
  if (d === addDays(dayOf(now), 1)) return `tomorrow ${clock(at)}`;
  if (d === addDays(dayOf(now), -1)) return `yesterday ${clock(at)}`;
  return `${day(at)} ${clock(at)}`;
}
/** 14:00 to 16:00 */
export const span = (from: Moment, to: Moment) => `${clock(from)} to ${clock(to)}`;

/** "5 min ago", "in 3 h", then a date. */
export function ago(at: Moment, now = Date.now()) {
  const ms = now - new Date(at).getTime();
  const m = Math.round(Math.abs(ms) / MINUTE);
  const say = (text: string) => (ms >= 0 ? `${text} ago` : `in ${text}`);
  if (m < 1) return "just now";
  if (m < 60) return say(`${m} min`);
  if (m < 24 * 60) return say(`${Math.round(m / 60)} h`);
  if (m < 8 * 24 * 60) return say(`${Math.round(m / 1440)} d`);
  return shortDate(at);
}
/** 1 h 20 min, from minutes. */
export function length(minutes: number) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
  return `${Math.round(m / 1440)} days`;
}
export const greeting = (hour: number) => (hour < 5 || hour >= 22 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
