import { currency, locale } from "@/config/site";

const numberFormat = new Intl.NumberFormat(locale);
const compactFormat = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
const moneyFormat = new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 });
const dayFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
const monthFormat = new Intl.DateTimeFormat(locale, { month: "short" });
const monthYearFormat = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
const clockFormat = new Intl.DateTimeFormat(locale, { timeStyle: "short" });
const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: "short" });
const agoFormat = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

export const formatNumber = (value: number) => numberFormat.format(value);
export const formatCompact = (value: number) => compactFormat.format(value).toUpperCase();
export const formatMoney = (value: number) => moneyFormat.format(value);

/** Reads "2026-12-25" as that calendar day here, not as midnight in London. */
export function parseDate(value: string): Date {
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return plain ? new Date(+plain[1], +plain[2] - 1, +plain[3]) : new Date(value);
}

export const formatWeekday = (value: string) => weekdayFormat.format(parseDate(value));
export const formatDay = (value: string) => dayFormat.format(parseDate(value));
export const formatDate = (value: string) => dateFormat.format(parseDate(value));
export const formatMonth = (value: string) => monthFormat.format(parseDate(value));
export const formatMonthYear = (value: string) => monthYearFormat.format(parseDate(value));
export const formatDateTime = (value: string) => timeFormat.format(new Date(value));

export const formatTime = (value: string) => clockFormat.format(new Date(value));

export function formatAgo(value: string, now = Date.now()): string {
  const seconds = Math.round((new Date(value).getTime() - now) / 1000);
  const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  if (Math.abs(seconds) > 7 * 86_400) return formatDate(value);
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) return agoFormat.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

/** A date as "2026-12-25", in local time. */
export function toDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day: string, count: number): string {
  const date = parseDate(day);
  date.setDate(date.getDate() + count);
  return toDay(date);
}

/** The same day in another month, or that month's last day when it is shorter. */
export function addMonths(day: string, count: number): string {
  const date = parseDate(day);
  const last = new Date(date.getFullYear(), date.getMonth() + count + 1, 0).getDate();
  return toDay(new Date(date.getFullYear(), date.getMonth() + count, Math.min(date.getDate(), last)));
}

/** The Monday of the week a day is in. */
export const startOfWeek = (day: string) => addDays(day, -((parseDate(day).getDay() + 6) % 7));

export const today = (offsetDays = 0) => addDays(toDay(new Date()), offsetDays);

/** Both ends included. */
export function daysBetween(start: string, end: string): number {
  return Math.round((parseDate(end).getTime() - parseDate(start).getTime()) / 86_400_000) + 1;
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;

export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

/** "hr_manager" → "HR manager" */
export function roleLabel(name: string): string {
  const text = name.replaceAll("_", " ");
  return (text[0].toUpperCase() + text.slice(1)).replace(/^Hr\b/, "HR");
}
