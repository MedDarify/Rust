export const count = (n: number, digits = 0) => n.toLocaleString("en-US", { maximumFractionDigits: digits });
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
/** How much more than before, in percent. Null when there was nothing before. */
export const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null);
export const percent = (part: number, of: number) => `${of ? Math.round((part / of) * 100) : 0}%`;
export const firstName = (name: string) => name.split(" ")[0];
/** People the helpers know nothing about yet. */
export const isNobody = (name: string) => name === "Unknown caller" || name === "Website visitor";
export const shortName = (name: string) => (isNobody(name) ? "them" : firstName(name));
export const list = (words: string[]) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
/** Only paths inside this app, so a link in an address can't send someone elsewhere. */
export const safePath = (path: string | null | undefined, fallback = "/app") => (path && /^\/app(?:[/?#]|$)/.test(path) && !path.includes("\\") ? path : fallback);
/** "23, six more than yesterday" */
export function compare(now: number, before: number, than: string) {
  const d = now - before;
  return d === 0 ? `The same as ${than}` : `${count(Math.abs(d))} ${d > 0 ? "more" : "fewer"} than ${than}`;
}
/** A small part of the text around the words that were searched. */
export const cut = (text: string, length = 90) => (text.length <= length ? text : `${text.slice(0, length).replace(/\s+\S*$/, "")}…`);
/** "a new lawn in our back yard" was said by somebody else. */
const MINE: Record<string, string> = { my: "their", our: "their", me: "them", us: "them", i: "they", we: "they", mine: "theirs", ours: "theirs" };
export const theirs = (text: string) => text.replace(/\b(my|our|me|us|i|we|mine|ours)\b/gi, (w) => MINE[w.toLowerCase()]);
export const wants = (want: string) => (want ? `Wants ${theirs(want.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()))}` : "");
