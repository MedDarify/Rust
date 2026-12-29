export const count = (n: number, digits = 0) => n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const mad = (n: number) => `${count(Math.round(n))} MAD`;
/** 10.7M MAD, for places without much room. */
export const madShort = (n: number) => (Math.abs(n) < 10_000 ? mad(n) : `${n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 })} MAD`);
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
/** 0.734 is 73%. */
export const share = (part: number, digits = 0) => `${(part * 100).toFixed(digits)}%`;
export const km = (n: number) => `${count(n, n < 10 && n % 1 ? 1 : 0)} km`;
export const tons = (kg: number) => `${(kg / 1000).toFixed(1)} t`;
export const degrees = (n: number) => `${n.toFixed(1).replace("-", "−")} °C`;
export const initials = (name: string) => {
  const words = name.replace(/^dr\.?\s+/i, "").split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
};
export const firstName = (name: string) => name.replace(/^dr\.?\s+/i, "").split(" ")[0];
/** Only paths inside this app, so a link in an address can't send someone elsewhere. */
export const safePath = (path: string | null | undefined, fallback = "/app") => (path && /^\/app(?:[/?#]|$)/.test(path) && !path.includes("\\") ? path : fallback);
/** How much more than before, in percent. Null when there was nothing before. */
export const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null);
/** The difference of two shares, in points: 0.951 after 0.93 is 2.1. */
export const points = (now: number, before: number) => Math.round((now - before) * 1000) / 10;
export const list = (words: string[]) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
export const bytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
/** Keeps numbers like WB-46475 on one line. */
export const whole = (text: string) => text.replace(/\b(WB|EX|PO|D|T|R)-(?=\d)/g, "$1\u2011");
