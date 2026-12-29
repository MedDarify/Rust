export const count = (n: number, digits = 0) => n.toLocaleString("en-US", { maximumFractionDigits: digits });
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
export const short = (n: number) => (Math.abs(n) < 10_000 ? count(n) : n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 }));
/** 0.734 is 73%. */
export const share = (part: number) => `${count(part * 100, Math.abs(part) < 0.1 ? 1 : 0)}%`;
export const bytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : n < 1024 ** 3 ? `${count(n / 1024 / 1024, 1)} MB` : `${count(n / 1024 ** 3, 1)} GB`);
/** How long something took: 40 ms, 1.2 s, 2 min 5 s. */
export const took = (ms: number) => (ms < 950 ? `${Math.max(1, Math.round(ms))} ms` : ms < 60_000 ? `${count(ms / 1000, 1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
/** How much more than before, in percent. Null when there was nothing before. */
export const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null);
export const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
};
export const firstName = (name: string) => name.split(" ")[0];
export const list = (words: string[]) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
/** Only paths inside this app, so a link in an address can't send someone elsewhere. */
export const safePath = (path: string | null | undefined, fallback = "/app") => (path && /^\/app(?:[/?#]|$)/.test(path) && !path.includes("\\") ? path : fallback);
/** A number in the unit of its column. */
export function inUnit(n: number, unit: "money" | "number" | "percent", tight = false) {
  const a = Math.abs(n);
  const text = tight && a >= 1000 ? a.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 }) : count(a, a < 100 ? 1 : 0);
  return `${n < 0 ? "−" : ""}${unit === "money" ? "$" : ""}${text}${unit === "percent" ? "%" : ""}`;
}
