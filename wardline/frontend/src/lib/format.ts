export const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 });
/** $18.4K, for places without much room. */
export const usdShort = (cents: number) => (Math.abs(cents) < 1_000_000 ? usd(Math.round(cents / 100) * 100) : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }));
export const count = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
export const percent = (part: number, all: number) => (all ? Math.round((part / all) * 1000) / 10 : 0);
export const initials = (name: string) => {
  const words = name.replace(/^Dr\.?\s+/i, "").split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
};
export const firstName = (name: string) => name.replace(/^Dr\.?\s+/i, "").split(" ")[0];
/** Only paths inside this app, so a link in an address can't send someone elsewhere. */
export const safePath = (path: string | null | undefined, fallback = "/app") => (path && /^\/app(?:[/?#]|$)/.test(path) && !path.includes("\\") ? path : fallback);
