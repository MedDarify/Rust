import { keywords, words } from './words.js';

/** Cuts a text into sentences. Points in "e.g." and "3.5" do not end one. */
export function sentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.replace(/^\s*([-*•]|#+|\d+\.)\s+/, '').split(/(?<=[.!?])(?<!\b(?:e\.g|i\.e|Mr|Ms|Dr|St|vs|etc)\.)\s+(?=[\p{Lu}\p{N}"“])/u))
    .map((s) => s.trim())
    .filter(Boolean);
}

export type Passage = { fileId: string; name: string; text: string; score: number };

/** Paragraphs of the files that fit the question best. Rare words count more (BM25). */
export function search(files: { id: string; name: string; text: string }[], question: string, most = 4): Passage[] {
  const asked = [...new Set(keywords(question))];
  if (!asked.length) return [];
  const all = files.flatMap((f) => paragraphs(f.text).map((text) => ({ fileId: f.id, name: f.name, text, words: words(`${f.name} ${text}`) })));
  const mean = all.reduce((n, p) => n + p.words.length, 0) / (all.length || 1);
  const rare = new Map(asked.map((w) => [w, Math.log(1 + (all.length + 0.5) / (all.filter((p) => p.words.includes(w)).length + 0.5))]));
  return all
    .map(({ words: own, ...p }) => {
      let score = 0;
      let found = 0;
      for (const w of asked) {
        const n = own.filter((x) => x === w).length;
        if (n) found++;
        score += ((rare.get(w) ?? 0) * n * 2.2) / (n + 1.2 * (0.25 + (0.75 * own.length) / mean));
      }
      return { ...p, score: found >= Math.min(2, Math.ceil(asked.length / 3)) ? score : 0 };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, most);
}
/** A heading belongs to the lines under it. */
function paragraphs(text: string) {
  const out: string[] = [];
  let head = '';
  for (const part of text.split(/\n\s*\n/)) {
    const p = part.trim();
    if (!p) continue;
    if (/^#+ .*$/.test(p) && !p.includes('\n')) head = p.replace(/^#+ /, '');
    else {
      out.push(head && !p.startsWith('#') ? `${head}\n${p}` : p.replace(/^#+ /, ''));
      head = '';
    }
  }
  if (head) out.push(head);
  return out;
}

/** The sentence of a passage that answers the question best. */
export function bestSentence(passage: string, question: string) {
  const asked = new Set(keywords(question));
  const scored = sentences(passage).map((s, i) => ({ s, i, score: words(s).filter((w) => asked.has(w)).length / Math.sqrt(8 + words(s).length) }));
  return scored.sort((a, b) => b.score - a.score || a.i - b.i)[0]?.s ?? passage;
}

/** Picks the sentences that carry the most of the text, and keeps their order. */
export function summary(text: string, most = 4): string[] {
  const list = sentences(text).filter((s) => s.split(/\s+/).length >= 4);
  if (list.length <= most) return list;
  const often = new Map<string, number>();
  for (const w of keywords(text)) often.set(w, (often.get(w) ?? 0) + 1);
  return list
    .map((s, i) => {
      const own = [...new Set(keywords(s))];
      const weight = own.reduce((n, w) => n + (often.get(w) ?? 0), 0) / Math.sqrt(own.length + 3);
      // Numbers and the first sentence usually matter.
      return { s, i, score: weight * (i === 0 ? 1.4 : 1) * (/\d/.test(s) ? 1.2 : 1) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
}

const LONG_WINDED: [RegExp, string][] = [
  [/\bin order to\b/gi, 'to'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bat the present time\b/gi, 'now'],
  [/\bin the event that\b/gi, 'if'],
  [/\bfor the purpose of\b/gi, 'for'],
  [/\bwith regards? to\b/gi, 'about'],
  [/\bin terms of\b/gi, 'in'],
  [/\ba (?:large|great) number of\b/gi, 'many'],
  [/\bthe majority of\b/gi, 'most'],
  [/\bis able to\b/gi, 'can'],
  [/\bare able to\b/gi, 'can'],
  [/\bhas the ability to\b/gi, 'can'],
  [/\bmake (?:a )?use of\b/gi, 'use'],
  [/\butili[sz]e\b/gi, 'use'],
  [/\bprior to\b/gi, 'before'],
  [/\bsubsequent to\b/gi, 'after'],
  [/\bapproximately\b/gi, 'about'],
  [/\bit is important to note that\s*/gi, ''],
  [/\bplease note that\s*/gi, ''],
  [/\bi (?:just )?wanted to\b/gi, 'I want to'],
  [/\bas a matter of fact,?\s*/gi, ''],
  [/\bneedless to say,?\s*/gi, ''],
];
const FILLER = /\b(?:really|very|just|actually|basically|simply|quite|literally|totally|definitely|essentially|obviously)\s+/gi;
const tidy = (text: string) =>
  text
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;])(?=[^\s\d])/g, '$1 ')
    .replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\bi\b(?=['’ ])/g, 'I')
    .trim();

/** Says the same with plainer words. */
export function improve(text: string) {
  let out = text;
  for (const [from, to] of LONG_WINDED) out = out.replace(from, to);
  out = tidy(out.replace(FILLER, '').replace(/([!?])\1+/g, '$1'));
  return /[\p{L}\p{N}]$/u.test(out) && out.split(/\s+/).length > 5 ? `${out}.` : out;
}
/** Plainer words, and only the sentences that carry the meaning. */
export function shorten(text: string) {
  const list = sentences(improve(text));
  if (list.length <= 1) return improve(text).replace(/\s*\([^)]*\)/g, '');
  return summary(list.join(' '), Math.max(1, Math.ceil(list.length / 2))).join(' ') || list[0];
}

/** The first words, for a title in a list. */
export function titleOf(text: string, max = 48) {
  const line = text.replace(/\s+/g, ' ').replace(/^(please|hey|hi|hello|can you|could you|i want to|i need to)\s+/i, '').trim();
  const cut = line.length <= max ? line : `${line.slice(0, line.lastIndexOf(' ', max) > 20 ? line.lastIndexOf(' ', max) : max)}...`;
  return (cut.charAt(0).toUpperCase() + cut.slice(1)).replace(/[?.!,;:]+$/, (end) => (end === '...' ? end : ''));
}
/** Roughly how many tokens a text has, for the built-in engine that has none. */
export const tokensOf = (text: string) => Math.ceil(text.length / 4);
