import { calculate, explain, matches, say, suggest, understand } from '../core/ask.js';
import { draft, wantsDraft } from '../core/drafts.js';
import { four, pictureTopic, wantsPicture } from '../core/pictures.js';
import { hash } from '../core/random.js';
import { sum } from '../core/sums.js';
import { plain, readTable, type Table } from '../core/table.js';
import { bestSentence, improve, search, shorten, summary, tokensOf } from '../core/text.js';
import { keywords, words } from '../core/words.js';
import { LOCAL } from '../core/plans.js';
import type { Block, Source, Step } from '../views.js';
import type { Ask, EnginePiece, Outcome, ReadFile } from './types.js';

export type Reply = { steps: Step[]; text: string; blocks: Block[]; sources: Source[]; next: string[]; last?: Ask['last']; remember?: string[] };

const HELP = ['Which regions missed their target last quarter?', 'What does our returns policy say?', 'Draft a launch plan for the new lamp'];
const say1 = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** Is this file named in the question? "summarize the launch notes" finds launch-notes.md. */
const named = (f: ReadFile, question: string) => {
  const own = keywords(f.name.replace(/\.\w+$/, ''));
  const asked = new Set(words(question));
  return own.length > 0 && own.every((w) => asked.has(w));
};

/**
 * The built-in engine. It has no language model: it reads tables, looks things up, works out sums and fills in
 * drafts. What it cannot do, it says. The same question on the same files always gets the same answer.
 */
export function reply(ask: Ask): Reply {
  const q = ask.question.trim();
  const low = q.toLowerCase();
  const none = { steps: [], blocks: [], sources: [], next: [] };

  const keep = /^(?:please )?remember(?: that)?[:,]?\s+(.{3,300})$/is.exec(q)?.[1];
  if (keep) {
    if (!ask.prefs.useMemory) return { ...none, text: 'Memory is off in your settings, so I did not keep this. You can turn it on under Settings, Memory.' };
    const fact = keep.charAt(0).toUpperCase() + keep.slice(1).replace(/[.!]*$/, '.');
    return { ...none, steps: [{ name: 'Saved to memory', detail: fact }], text: `I will keep this in mind: ${fact} You can see and delete it under Settings, Memory.`, remember: [fact] };
  }

  const total = sum(q);
  if (total) return { ...none, steps: [{ name: 'Worked out the sum', detail: total.said }], text: `${total.said} = **${total.value.toLocaleString('en-US', { maximumFractionDigits: 6 })}**` };

  if (wantsPicture(q)) {
    const topic = pictureTopic(q);
    return { ...none, steps: [{ name: 'Chose colors, a shape and light', detail: topic }], text: `Here are four versions of "${topic}". They are abstract pictures, drawn by code from your words. Open one in the studio to change it.`, blocks: [{ type: 'pictures', prompt: topic, recipes: four(topic, hash(ask.today) % 100_000) }], next: ['Make it darker', 'Make it warmer'] };
  }

  const wish = wantsDraft(q);
  if (wish) {
    const made = draft(wish.kind, wish.topic, wish.to, ask.me);
    const gaps = made.blocks.filter((b) => /\[.+?\]/.test(b.text)).length;
    return { ...none, steps: [{ name: `Picked the parts of ${/^[aeiou]/.test(wish.kind) ? 'an' : 'a'} ${wish.kind}`, detail: `${made.blocks.length} parts` }], text: `Here is a first version of the ${wish.kind}${wish.topic === 'this' ? '' : ` about ${wish.topic}`}. ${gaps ? `${say1(gaps, 'place')} in [brackets] ${gaps === 1 ? 'needs' : 'need'} a fact that only you know.` : 'Change what does not fit.'} Open it as a document to work on it.`, blocks: [{ type: 'draft', ...made }] };
  }

  const inText = /^(shorten|make (?:this|it) shorter|improve|make (?:this|it) (?:clearer|better|plainer)|summari[sz]e|tl;?dr)(?: this| the following| that)?(?: text)?\s*[:\n]\s*([\s\S]{20,})$/i.exec(q);
  if (inText) {
    const [, how, text] = inText;
    const out = /^(short|make (?:this|it) shorter)/i.test(how) ? shorten(text) : /^(sum|tl)/i.test(how) ? summary(text, 3).join(' ') : improve(text);
    const count = (t: string) => t.trim().split(/\s+/).length;
    return { ...none, steps: [{ name: 'Rewrote your text', detail: `${count(text)} words became ${count(out)}` }], text: out };
  }

  const near = [...ask.attached, ...ask.library.filter((f) => !ask.attached.some((a) => a.id === f.id))];
  const wantsSummary = /\b(summari[sz]e|summary|tl;?dr|key points|main points|overview of|what('s| is) in)\b/.test(low);
  const file = near.find((f) => named(f, q)) ?? (ask.attached.length === 1 ? ask.attached[0] : undefined);
  const tableOf = (f: ReadFile) => (f.kind === 'SHEET' ? readTable(f.text) : null);

  if (wantsSummary && file) {
    const table = tableOf(file);
    const steps = [{ name: `Read ${file.name}`, detail: table ? say1(table.rows.length, 'row') : `${say1(file.text.split(/\s+/).length, 'word')}` }];
    if (table) return { ...none, steps, ...describe(file.name, table), sources: [{ fileId: file.id, name: file.name }] };
    const points = summary(file.text, ask.prefs.length === 'SHORT' ? 2 : ask.prefs.length === 'LONG' ? 7 : 4);
    return { ...none, steps: [...steps, { name: 'Picked the sentences that carry the most', detail: String(points.length) }], text: `The main points of ${file.name}:\n\n${points.map((p) => `- ${p}`).join('\n')}`, sources: [{ fileId: file.id, name: file.name }], next: ['Which dates are in it?'] };
  }

  // A question to a table: the attached one, the named one, the one of the last question, or the one that fits best.
  const sheets = near.flatMap((f) => {
    const table = tableOf(f);
    return table ? [{ f, table }] : [];
  });
  const lastSheet = ask.last && sheets.find((s) => s.f.id === ask.last?.fileId);
  const order = sheets
    .map((s) => ({ ...s, score: matches(s.table, q) + (ask.attached.some((a) => a.id === s.f.id) ? 5 : 0) + (named(s.f, q) ? 4 : 0) + (s === lastSheet ? 1.5 : 0) }))
    .filter((s) => s.score > 0 || s.f.id === lastSheet?.f.id)
    .sort((a, b) => b.score - a.score);
  for (const { f, table } of order.slice(0, 3)) {
    const before = ask.last?.fileId === f.id ? ask.last.query : undefined;
    const understood = understand(table, q, before);
    if (!understood) continue;
    // One loose word in common is not enough to answer from a table nobody mentioned.
    const sure = ask.attached.some((a) => a.id === f.id) || named(f, q) || !!before || matches(table, q) >= 2 || (matches(table, q) === 1 && /\b(how (many|much)|total|average|which|top|best|worst|highest|lowest|by|per|compare|show|chart|trend)\b/.test(low) && !!understood.query.metric);
    if (!sure) continue;
    const result = calculate(table, understood.query);
    const told = explain(table, understood, result);
    return { steps: [{ name: `Read ${f.name}`, detail: `${say1(table.rows.length, 'row')}, ${say1(table.columns.length, 'column')}` }, ...understood.steps, { name: 'Did the arithmetic', detail: `${say1(result.used, 'row')} used` }], ...told, sources: [{ fileId: f.id, name: f.name, quote: `${say1(result.used, 'row')} of ${result.of.toLocaleString('en-US')}` }], last: { fileId: f.id, query: understood.query } };
  }

  if (/\b(e-?mails?|mails?|inbox|letters?)\b/.test(low) && /\b(reply|answer|respond|waiting|urgent|need|unread|open|important)\b/.test(low)) {
    if (!ask.letters.length) return { ...none, steps: [{ name: 'Looked through the inbox' }], text: 'No letter in the inbox is waiting for an answer.' };
    const urgent = ask.letters.filter((l) => l.urgent);
    return { ...none, steps: [{ name: 'Looked through the inbox', detail: say1(ask.letters.length, 'letter') }], text: `${say1(ask.letters.length, 'letter waits', 'letters wait')} for an answer${urgent.length ? `, and **${urgent.length === 1 ? `the one from ${urgent[0].name} is` : `${urgent.length} are`} urgent**` : ''}. The inbox agent can write the first answers for you.`, blocks: [{ type: 'table', title: 'Letters that wait', head: ['From', 'Subject', 'Urgent'], rows: ask.letters.slice(0, 20).map((l) => [l.name, l.subject, l.urgent ? 'Yes' : 'No']), numeric: [false, false, false] }] };
  }

  const texts = near.filter((f) => f.kind !== 'SHEET');
  const found = search(texts, q, ask.prefs.length === 'SHORT' ? 2 : ask.prefs.length === 'LONG' ? 5 : 3);
  if (found.length) {
    const strong = found.filter((p) => p.score >= found[0].score * 0.55);
    const quotes = strong.map((p) => ({ ...p, quote: bestSentence(p.text, q) }));
    const [first, ...more] = quotes.filter((x, i, all) => all.findIndex((y) => y.quote === x.quote) === i);
    const sources = quotes.map((x) => ({ fileId: x.fileId, name: x.name, quote: x.quote })).filter((x, i, all) => all.findIndex((y) => y.fileId === x.fileId) === i);
    return { ...none, steps: [{ name: 'Searched the library', detail: say1(texts.length, 'file') }, { name: `Found ${say1(found.length, 'passage')}`, detail: sources.map((s) => s.name).join(', ') }], text: `${first.quote}\n\nThis is from ${first.name}.${more.length ? ` I also found:\n\n${more.map((m) => `- ${m.quote} (${m.name})`).join('\n')}` : ''}`, sources, next: [`Summarize ${first.name}`] };
  }

  const notes = ask.memories.filter((m) => keywords(q).some((w) => words(m).includes(w)));
  if (notes.length) return { ...none, steps: [{ name: 'Looked in your memory' }], text: `You asked me to remember this: ${notes.join(' ')}` };

  if (/^(hi|hello|hey|good (morning|evening|afternoon)|thanks|thank you)\b/.test(low) && words(q).length < 6) return { ...none, text: low.startsWith('thank') ? 'You are welcome.' : `Hello ${ask.me.split(' ')[0]}. Ask me about a file, a number or a text.`, next: HELP };
  if (/\b(what can you do|help|how do you work|who are you)\b/.test(low)) return { ...none, text: 'I am the built-in engine of Gloam. I can answer questions about your tables and draw the chart, find passages in your files and show where they are from, sum up a file, start an email, plan or checklist, make text shorter, work out sums, and draw abstract pictures.\n\nI have no language model. For open questions, an admin can add a Claude key.', next: HELP };

  return { ...none, steps: near.length ? [{ name: 'Searched the library', detail: say1(near.length, 'file') }] : [], text: `I found nothing about this in ${near.length ? `the ${say1(near.length, 'file')} I can read` : 'your files, because the library is off for this chat'}. The built-in engine only answers from files, numbers and your own words, and it does not guess.\n\nAdd a file with the answer, or choose a Claude model for open questions.`, next: sheets[0] ? suggest(sheets[0].table) : HELP };
}

function describe(name: string, t: Table): { text: string; blocks: Block[]; next: string[] } {
  const numbers = t.columns.map((c, i) => ({ c, i })).filter((x) => x.c.type === 'number');
  const rows = numbers.map(({ c }) => {
    const get = (agg: 'sum' | 'avg' | 'min' | 'max') => say(calculate(t, { metric: c.name, agg, where: [], sort: 'high' }).total ?? 0, c.unit);
    return [plain(c.name), get('sum'), get('avg'), get('min'), get('max')];
  });
  const labels = t.columns.filter((c) => c.type === 'text').map((c) => plain(c.name).toLowerCase());
  return {
    text: `${name} has **${say1(t.rows.length, 'row')}** and ${say1(t.columns.length, 'column')}. ${numbers.length ? `${say1(numbers.length, 'column holds', 'columns hold')} numbers` : 'No column holds numbers'}${labels.length ? `, and you can group them by ${labels.slice(0, 4).join(', ')}` : ''}.`,
    blocks: rows.length ? [{ type: 'table', title: `Numbers in ${name}`, head: ['Column', 'Sum', 'Average', 'Lowest', 'Highest'], rows, numeric: [false, true, true, true, true] }] : [],
    next: suggest(t),
  };
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function* answerLocally(ask: Ask, signal: AbortSignal): AsyncGenerator<EnginePiece> {
  const r = reply(ask);
  for (const step of r.steps) yield { type: 'step', step };
  for (const block of r.blocks) if (block.type === 'chart' || block.type === 'pictures') yield { type: 'block', block };
  // The words leave at reading speed, so a person can follow them and stop them.
  for (const part of r.text.match(/(?:\S+\s*){1,3}/g) ?? []) {
    if (signal.aborted) return;
    yield { type: 'text', text: part };
    await pause(12);
  }
  for (const block of r.blocks) if (block.type === 'table' || block.type === 'draft') yield { type: 'block', block };
  const outcome: Outcome = { sources: r.sources, next: r.next, model: LOCAL, tokensIn: tokensOf(ask.question), tokensOut: tokensOf(r.text), last: r.last ?? null, remember: r.remember ?? [] };
  yield { type: 'outcome', outcome };
}
