import type { AgentKind, AgentTemplate, DocBlock } from '../views.js';
import { calculate, explain, type Query, say, share, spanName, type Understood } from './ask.js';
import { block } from './drafts.js';
import { dateOf, plain, type Table } from './table.js';

/** What can be started with one click. The steps are the real ones: a run shows them one by one. */
export const TEMPLATES: Record<AgentKind, AgentTemplate> = {
  INBOX: { kind: 'INBOX', name: 'Inbox triage', about: 'Sorts new letters and writes the first answers.', steps: ['Read new letters', 'Sort them by what they want', 'Write first answers', 'Ask before sending'], asks: 'Asks you before it sends anything about money, contracts or an unhappy person', tools: ['Mail'], needsFile: false, needsModel: false, schedule: { every: 'DAY', at: '08:00', weekday: 1 } },
  REPORT: { kind: 'REPORT', name: 'Weekly report', about: 'Turns a table into a report with the numbers that changed.', steps: ['Read the table', 'Compare with the month before', 'Look for missed targets', 'Write the report'], asks: 'Saves the report as a document and tells you', tools: ['Library', 'Documents'], needsFile: true, needsModel: false, schedule: { every: 'WEEK', at: '09:00', weekday: 1 } },
  WATCH: { kind: 'WATCH', name: 'Target watch', about: 'Looks at a table and tells you when something falls behind its target.', steps: ['Read the table', 'Compare with the target', 'Tell the team'], asks: 'Only tells you. It changes nothing', tools: ['Library'], needsFile: true, needsModel: false, schedule: { every: 'DAY', at: '07:30', weekday: 1 } },
  TIDY: { kind: 'TIDY', name: 'Library tidy', about: 'Finds copies and unclear file names.', steps: ['Look through the library', 'Find copies', 'Find unclear names', 'Ask before changing'], asks: 'Asks you before it deletes or renames a file', tools: ['Library'], needsFile: false, needsModel: false, schedule: { every: 'WEEK', at: '18:00', weekday: 5 } },
  DIGEST: { kind: 'DIGEST', name: 'Chat digest', about: 'Sums up the chats of your week in one document.', steps: ['Collect your chats', 'Pick what was answered', 'Write the digest'], asks: 'Reads only your own chats', tools: ['Chats', 'Documents'], needsFile: false, needsModel: false, schedule: { every: 'WEEK', at: '17:00', weekday: 5 } },
  ASK: { kind: 'ASK', name: 'Your own agent', about: 'Asks the same question again and again and saves the answer.', steps: ['Read the instructions', 'Ask the engine', 'Save the answer'], asks: 'Saves the answer as a document', tools: ['Library', 'Documents'], needsFile: false, needsModel: false, schedule: { every: 'MANUAL', at: '09:00', weekday: 1 } },
};

type Shape = { time: string; metric: string; goal?: string; label?: string; month: string; from: string; to: string };
/** The columns a report needs, and the newest month in the table. */
export function shapeOf(t: Table): Shape | null {
  const time = t.columns.find((c) => c.type === 'date');
  const numbers = t.columns.filter((c) => c.type === 'number');
  const goal = numbers.find((c) => /target|goal|quota|budget/i.test(c.name));
  const metric = numbers.filter((c) => c !== goal).sort((a, b) => Number(b.unit === 'money') - Number(a.unit === 'money'))[0];
  if (!time || !metric) return null;
  const i = t.columns.indexOf(time);
  const last = t.rows.flatMap((r) => dateOf(r[i]) ?? []).sort().at(-1);
  if (!last) return null;
  const label = t.columns.find((c) => c.type === 'text' && new Set(t.rows.map((r) => r[t.columns.indexOf(c)])).size <= 20)?.name;
  return { time: time.name, metric: metric.name, goal: goal?.name, label, ...monthRange(last.slice(0, 7)) };
}
function monthRange(month: string) {
  const end = new Date(`${month}-01T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { month, from: `${month}-01`, to: end.toISOString().slice(0, 10) };
}
const before = (month: string) => {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

export type Behind = { name: string; value: number; goal: number; gap: number };
/** What is more than `percent` under its target in the newest month. */
export function behind(t: Table, s: Shape, percent: number): Behind[] {
  if (!s.goal || !s.label) return [];
  const { rows } = calculate(t, { metric: s.metric, agg: 'sum', by: s.label, compare: s.goal, only: 'under', where: [], from: s.from, to: s.to, sort: 'high' });
  return rows.map((r) => ({ name: r.key, value: r.value, goal: r.other ?? 0, gap: -(r.gap ?? 0) })).filter((r) => r.gap * 100 >= percent).sort((a, b) => b.gap - a.gap);
}
export function change(t: Table, s: Shape) {
  const total = (range: { from: string; to: string }) => calculate(t, { metric: s.metric, agg: 'sum', where: [], from: range.from, to: range.to, sort: 'high' }).total;
  const [now, was] = [total(s) ?? 0, total(monthRange(before(s.month)))];
  return { now, was, change: was ? (now - was) / was : null };
}

export function report(t: Table, s: Shape, file: string, title: string): DocBlock[] {
  const unit = t.columns.find((c) => c.name === s.metric)?.unit ?? 'number';
  const what = plain(s.metric).toLowerCase();
  const month = spanName(s.month);
  const c = change(t, s);
  const tell = (query: Query, period?: string) => explain(t, { query, steps: [], period } satisfies Understood, calculate(t, query)).text.replaceAll('**', '');
  const out: DocBlock[] = [block('title', title)];
  out.push(block('text', `${what.charAt(0).toUpperCase()}${what.slice(1)} in ${month} was ${say(c.now, unit)}${c.change === null ? '' : `, ${share(c.change)} ${c.change < 0 ? 'less' : 'more'} than the month before (${say(c.was ?? 0, unit)})`}.`));
  if (s.label) {
    const range = { from: s.from, to: s.to };
    out.push(block('heading', `By ${plain(s.label).toLowerCase()}`));
    for (const r of calculate(t, { metric: s.metric, agg: 'sum', by: s.label, compare: s.goal, where: [], ...range, sort: 'high' }).rows.slice(0, 8)) out.push(block('bullet', `${r.key}: ${say(r.value, unit)}${r.other === undefined ? '' : `, ${share(r.gap ?? 0)} ${(r.gap ?? 0) < 0 ? 'under' : 'over'} target`}`));
    const late = behind(t, s, 5);
    if (late.length) out.push(block('heading', 'To look at'), ...late.slice(0, 5).map((b) => block('todo', `Find out why ${b.name} is ${share(b.gap)} under target (${say(b.value, unit)} of ${say(b.goal, unit)})`)));
  }
  out.push(block('heading', 'Over time'), block('text', tell({ metric: s.metric, agg: 'sum', by: s.time, span: 'month', where: [], sort: 'time' })), block('note', `Calculated from ${file}. Every number is a sum of its rows.`));
  return out;
}

const VAGUE = /\b(untitled|copy|final|new|draft|old|neu|test|asdf|document|scan)\b|\(\d+\)|\bv?\d+$/i;
/** A clear name in small letters with dashes, or null when the name is fine. */
export function betterName(name: string, text: string | null): string | null {
  const dot = name.lastIndexOf('.');
  const [stem, end] = dot > 0 ? [name.slice(0, dot), name.slice(dot).toLowerCase()] : [name, ''];
  const spaced = stem.replace(/[_-]+/g, ' ');
  const messy = /\s{2,}|[()&%#!]|\s-\s/.test(stem) || (VAGUE.test(spaced) && /copy|final|untitled|\(\d+\)/i.test(spaced));
  if (!messy) return null;
  // The first heading of a text says best what it is about.
  const heading = /^#\s+(.{4,60})$/m.exec(text ?? '')?.[1];
  const bare = (heading ?? spaced.replace(/\(\d+\)/g, ' ').replace(/\b(copy( of)?|final|new|old|untitled|draft)\b/gi, ' ')).normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase().split(/\s+/).join('-');
  return bare.length > 2 && `${bare}${end}` !== name ? `${bare}${end}` : null;
}
