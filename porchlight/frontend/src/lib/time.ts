/** Every time in the app is shown on the clock of the shop, not on the clock of this computer. */
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export type Moment = string | number | Date;
let zone = "UTC";

/**
 * `ahead` is how many minutes the server's clock in this zone is ahead of UTC now. Countries change their rules,
 * and an old browser may not know it yet. Then the server is right, so a visit stands where it was booked.
 */
export function setZone(timeZone: string, ahead?: number) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    zone = timeZone;
  } catch {
    zone = "UTC"; // this browser does not know the zone
  }
  if (ahead === undefined || ahead % 60) return;
  const own = Math.round((wall(Date.now()) - Date.now()) / MINUTE);
  if (Math.abs(own - ahead) > 1) zone = ahead ? `Etc/GMT${ahead > 0 ? "-" : "+"}${Math.abs(ahead) / 60}` : "UTC";
}

const parts = (at: Moment) => {
  const out: Record<string, string> = {};
  for (const { type, value } of new Intl.DateTimeFormat("en-CA", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(at))) out[type] = value;
  return out;
};
/** What the clock on the wall of the shop shows, as if that were UTC. */
function wall(at: Moment) {
  const p = parts(at);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
}
/** The moment when the clock of the shop shows this day and minute. */
export function momentOf(day: string, minute: number) {
  const want = Date.parse(`${day}T00:00:00Z`) + minute * MINUTE;
  let at = want;
  for (let i = 0; i < 2; i++) at += want - wall(at); // the second round helps on days when the clocks change
  return new Date(at).toISOString();
}

const cache = new Map<string, Intl.DateTimeFormat>();
function show(at: Moment, name: string, options: Intl.DateTimeFormatOptions) {
  const key = `${zone}|${name}`;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat("en-US", { timeZone: zone, ...options })));
  return f.format(new Date(at)).replace(" ", " ");
}

/** 3:30 PM */
export const clock = (at: Moment) => show(at, "clock", { hour: "numeric", minute: "2-digit" });
/** Tue, Dec 29 */
export const day = (at: Moment) => show(at, "day", { weekday: "short", month: "short", day: "numeric" });
/** Tuesday, December 29 */
export const dayLong = (at: Moment) => show(at, "long", { weekday: "long", month: "long", day: "numeric" });

/** The day on the calendar of the shop, like 2026-12-29. */
export const dayOf = (at: Moment) => {
  const p = parts(at);
  return `${p.year}-${p.month}-${p.day}`;
};
export const minuteOf = (at: Moment) => {
  const p = parts(at);
  return Number(p.hour) * 60 + Number(p.minute);
};
export const hourOf = (at: Moment) => Number(parts(at).hour);
export const today = () => dayOf(Date.now());
export const addDays = (text: string, n: number) => new Date(Date.parse(`${text}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
/** 0 is Sunday. */
export const weekdayOf = (text: string) => new Date(`${text}T00:00:00Z`).getUTCDay();
/** The Monday of the week. */
export const mondayOf = (text: string) => addDays(text, -((weekdayOf(text) + 6) % 7));
/** Dec 29 for 2026-12-29, whatever the zone. */
export const plainDay = (text: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) => new Date(`${text.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...options });

/** 9 AM for 540, 9:30 AM for 570. */
export function minuteText(minute: number) {
  const m = ((minute % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}
/** 540 for "09:00", the value of a time field. */
export const minuteFrom = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
export const fieldTime = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
/** 1:05 for 65 seconds. */
export const lengthText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
/** 2 min 48 sec */
export const lengthLong = (seconds: number) => (seconds < 60 ? `${seconds} sec` : `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} sec` : ""}`);

/** The time, and the day too when it is not today. */
export function when(at: Moment, now: Moment = Date.now()) {
  const d = dayOf(at);
  const t = dayOf(now);
  if (d === t) return clock(at);
  if (d === addDays(t, 1)) return `Tomorrow, ${clock(at)}`;
  if (d === addDays(t, -1)) return `Yesterday, ${clock(at)}`;
  return `${day(at)}, ${clock(at)}`;
}
/** The time for today, and only the day for everything else. */
export function short(at: Moment, now: Moment = Date.now()) {
  const d = dayOf(at);
  const t = dayOf(now);
  return d === t ? clock(at) : d === addDays(t, -1) ? "Yesterday" : d === addDays(t, 1) ? "Tomorrow" : day(at);
}
/** Today, Yesterday, or the date. For the lines between days in a list. */
export function dayName(at: Moment, now: Moment = Date.now()) {
  const d = dayOf(at);
  const t = dayOf(now);
  return d === t ? "Today" : d === addDays(t, -1) ? "Yesterday" : d === addDays(t, 1) ? "Tomorrow" : dayLong(at);
}
/** "5 min ago", "in 3 h", then a date. */
export function ago(at: Moment, now = Date.now()) {
  const ms = now - new Date(at).getTime();
  const m = Math.round(Math.abs(ms) / MINUTE);
  const say = (text: string) => (ms >= 0 ? `${text} ago` : `in ${text}`);
  if (m < 1) return "just now";
  if (m < 60) return say(`${m} min`);
  if (m < 24 * 60) return say(`${Math.round(m / 60)} h`);
  if (m < 7 * 24 * 60) return say(`${Math.round(m / 1440)} d`);
  return day(at);
}
/** "2 hours", for how long somebody has been waiting. */
export function waited(since: Moment, now = Date.now()) {
  const m = Math.max(1, Math.round((now - new Date(since).getTime()) / MINUTE));
  const say = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return m < 60 ? say(m, "minute") : m < 48 * 60 ? say(Math.round(m / 60), "hour") : say(Math.round(m / 1440), "day");
}
export const greeting = (hour: number) => (hour < 5 || hour > 21 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
