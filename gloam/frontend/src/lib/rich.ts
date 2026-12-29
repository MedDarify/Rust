/** A small part of Markdown: paragraphs, lists and bold words. It returns data, so nothing in an answer can become HTML. */
export type Run = { text: string; bold: boolean };
export type Part = { type: "p" | "h"; runs: Run[] } | { type: "ul" | "ol"; items: Run[][] };

export const runs = (line: string): Run[] =>
  line
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((t) => (t.startsWith("**") && t.endsWith("**") && t.length > 4 ? { text: t.slice(2, -2), bold: true } : { text: t.replaceAll("**", ""), bold: false }));

export function rich(text: string): Part[] {
  const out: Part[] = [];
  let open: string[] = [];
  const flush = () => {
    if (open.length) out.push({ type: "p", runs: runs(open.join("\n")) });
    open = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const item = /^\s*(?:([-*•])|\d+[.)])\s+(.*)$/.exec(line);
    const head = /^#{1,6}\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const type = item[1] ? "ul" : "ol";
      const last = out.at(-1);
      if (last?.type === type) last.items.push(runs(item[2]));
      else out.push({ type, items: [runs(item[2])] });
    } else if (head) {
      flush();
      out.push({ type: "h", runs: runs(head[1]) });
    } else if (line.trim()) open.push(line);
    else flush();
  }
  flush();
  return out;
}
/** For copying and reading aloud. */
export const bare = (text: string) => text.replaceAll("**", "").replace(/^#{1,6}\s+/gm, "");
