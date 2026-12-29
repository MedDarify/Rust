export const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 });
/** $18.4K, for places without much room. */
export const usdShort = (cents: number) => (Math.abs(cents) < 1_000_000 ? usd(Math.round(cents / 100) * 100) : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }));
export const count = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
export const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
};
export const firstName = (name: string) => name.split(" ")[0];
/** Only paths inside this app, so a link in an address can't send someone elsewhere. */
export const safePath = (path: string | null | undefined, fallback = "/app") => (path && /^\/app(?:[/?#]|$)/.test(path) && !path.includes("\\") ? path : fallback);
/** 0.734 is 73%. */
export const share = (part: number, digits = 0) => `${(part * 100).toFixed(digits)}%`;
/** Stock is counted to two digits at most: 12.5 kg. */
export const amount = (n: number, unit: string) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;
/** How much more than before, in percent. Null when there was nothing before. */
export const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null);
/** "12.50" becomes 1250 cents. Null when it is not an amount. */
export function centsOf(text: string) {
  const clean = text.trim().replace(/^\$/, "").replace(/,(?=\d{3})/g, "");
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}
/** 1250 cents as "12.50", for an input. */
export const moneyText = (cents: number) => (cents / 100).toFixed(2);
