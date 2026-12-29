import type { DocBlock, DocBlockType } from "@/gen/views";

export const newId = () => Math.random().toString(36).slice(2, 10);
export const makeBlock = (type: DocBlockType, text = ""): DocBlock => ({ id: newId(), type, text, ...(type === "todo" && { done: false }) });

const SIGNS: [RegExp, DocBlockType, boolean?][] = [[/^#\s/, "title"], [/^##\s/, "heading"], [/^\[x\]\s/i, "todo", true], [/^\[\s?\]\s/, "todo"], [/^[-*]\s/, "bullet"], [/^>\s/, "note"]];
/** "- " at the start of a line makes it a point, "[] " a thing to do, and so on. */
export function typed(block: DocBlock, text: string): DocBlock {
  if (block.type === "text") for (const [sign, type, done] of SIGNS) if (sign.test(text)) return { id: block.id, type, text: text.replace(sign, ""), ...(type === "todo" && { done: !!done }) };
  return { ...block, text };
}
/** Enter: the rest of the line goes into a new part. Enter in an empty point ends the list. */
export function split(blocks: DocBlock[], id: string, at: number): { blocks: DocBlock[]; focus: string } {
  const i = blocks.findIndex((b) => b.id === id);
  const b = blocks[i];
  const list = b.type === "bullet" || b.type === "todo";
  if (list && !b.text) return { blocks: blocks.with(i, { id: b.id, type: "text", text: "" }), focus: id };
  const next = makeBlock(list ? b.type : "text", b.text.slice(at));
  return { blocks: blocks.toSpliced(i, 1, { ...b, text: b.text.slice(0, at) }, next), focus: next.id };
}
/** Backspace at the start: first it becomes plain text, then it joins the part above. */
export function join(blocks: DocBlock[], id: string): { blocks: DocBlock[]; focus: string; at: number } | null {
  const i = blocks.findIndex((b) => b.id === id);
  const b = blocks[i];
  if (b.type !== "text" && b.type !== "title") return { blocks: blocks.with(i, { id, type: "text", text: b.text }), focus: id, at: 0 };
  const above = blocks[i - 1];
  if (!above) return null;
  return { blocks: blocks.toSpliced(i - 1, 2, { ...above, text: above.text + b.text }), focus: above.id, at: above.text.length };
}
export const move = (blocks: DocBlock[], id: string, step: -1 | 1) => {
  const i = blocks.findIndex((b) => b.id === id);
  const j = i + step;
  if (j < 0 || j >= blocks.length) return blocks;
  return blocks.with(i, blocks[j]).with(j, blocks[i]);
};
/** Pasted text becomes parts, line by line. */
export const fromPaste = (text: string) => text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => typed(makeBlock("text"), l));
export const wordsIn = (blocks: DocBlock[]) => blocks.reduce((n, b) => n + (b.text.match(/\S+/g)?.length ?? 0), 0);

export type Bit = { text: string; kind: "same" | "gone" | "new" };
/** What changed between two texts, word by word. */
export function compare(before: string, after: string): Bit[] {
  const a = before.split(/(\s+)/).filter(Boolean);
  const b = after.split(/(\s+)/).filter(Boolean);
  if (a.length * b.length > 400_000) return [{ text: before, kind: "gone" }, { text: after, kind: "new" }];
  const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out: Bit[] = [];
  const add = (text: string, kind: Bit["kind"]) => {
    const last = out.at(-1);
    if (last?.kind === kind) last.text += text;
    else out.push({ text, kind });
  };
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      add(a[i++], "same");
      j++;
    } else if (i < a.length && (j >= b.length || t[i + 1][j] >= t[i][j + 1])) add(a[i++], "gone");
    else add(b[j++], "new");
  }
  return out;
}
