const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const count = new Intl.NumberFormat("en-US");

/** $1,234 or $12.50: cents are shown only when there are any. */
export const usd = (cents: number) => (cents % 100 === 0 ? whole : exact).format(cents / 100);
/** For estimates and big totals. */
export const usdRound = (cents: number) => whole.format(Math.round(cents / 100));
/** $31.1K, for axes and tight spaces. */
export function usdShort(cents: number) {
  const n = cents / 100;
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 10_000) return `$${(n / 1000).toFixed(0)}K`;
  if (Math.abs(n) >= 1000) return `$${(n / 1000).toFixed(1).replace(".0", "")}K`;
  return `$${n.toFixed(0)}`;
}
export const num = (n: number) => count.format(n);
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

export function ago(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : d < 14 ? `${d} days ago` : day(iso);
}
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const dateTime = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** The day `n` days from now. */
export const dayFromNow = (n: number) => day(new Date(Date.now() + n * 86_400_000).toISOString());
/** The clock hour `n` hours ago. */
export const hourAgo = (n: number) => new Date(Date.now() - n * 3_600_000).toLocaleTimeString("en-US", { hour: "numeric" });

export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase();

/** "12.50" or "$1,200" to cents. NaN when it is not an amount. */
export function toCents(text: string) {
  const t = text.replace(/[$,\s]/g, "");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : NaN;
}
export const fromCents = (cents: number) => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2));
