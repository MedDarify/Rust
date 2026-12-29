import type { Block, ChartRow, Column, Step, Unit } from '../views.js';
import { dateOf, numberOf, plain, type Table } from './table.js';
import { stem, words } from './words.js';

export const AGGS = ['sum', 'avg', 'min', 'max', 'count'] as const;
export const SPANS = ['day', 'week', 'month', 'quarter', 'year'] as const;
export type Agg = (typeof AGGS)[number];
export type Span = (typeof SPANS)[number];
/** A question to a table, as data. The words of a person or a model become this, and only this is calculated. */
export type Query = {
  metric: string | null; // null counts the rows
  agg: Agg;
  by?: string;
  span?: Span;
  where: { column: string; is: string[] }[];
  from?: string;
  to?: string;
  compare?: string;
  only?: 'under' | 'over';
  sort: 'high' | 'low' | 'time';
  top?: number;
};

export class TableProblem extends Error {}
const column = (t: Table, name: string) => {
  const i = t.columns.findIndex((c) => c.name.toLowerCase() === name.toLowerCase());
  if (i < 0) throw new TableProblem(`There is no column "${name}". The columns are ${t.columns.map((c) => c.name).join(', ')}.`);
  return i;
};

/** The start of the span a day lies in, as something that sorts by time. */
function spanOf(day: string, span: Span) {
  if (span === 'day') return day;
  if (span === 'month') return day.slice(0, 7);
  if (span === 'year') return day.slice(0, 4);
  if (span === 'quarter') return `${day.slice(0, 4)}-Q${Math.ceil(+day.slice(5, 7) / 3)}`;
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function spanName(key: string) {
  if (/^\d{4}-\d{2}$/.test(key)) return `${MONTH[+key.slice(5) - 1]} ${key.slice(0, 4)}`;
  if (/^\d{4}-Q\d$/.test(key)) return `${key.slice(5)} ${key.slice(0, 4)}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return `${+key.slice(8)} ${MONTH[+key.slice(5, 7) - 1]} ${key.slice(0, 4)}`;
  return key;
}

export type Result = { rows: ChartRow[]; total: number | null; other: number | null; used: number; of: number; groups: number };

const fold = (agg: Agg, list: number[]) => {
  if (agg === 'count') return list.length;
  if (!list.length) return 0;
  if (agg === 'min') return Math.min(...list);
  if (agg === 'max') return Math.max(...list);
  const sum = list.reduce((a, b) => a + b, 0);
  return agg === 'avg' ? sum / list.length : sum;
};
const clean = (n: number) => Math.round(n * 1e6) / 1e6;

/** Does the arithmetic. Everything a person reads in an answer comes from here. */
export function calculate(t: Table, q: Query): Result {
  const metric = q.metric === null ? -1 : column(t, q.metric);
  if (metric >= 0 && t.columns[metric].type !== 'number') throw new TableProblem(`"${q.metric}" holds no numbers.`);
  const by = q.by === undefined ? -1 : column(t, q.by);
  const compare = q.compare === undefined ? -1 : column(t, q.compare);
  const where = q.where.map((w) => ({ i: column(t, w.column), is: new Set(w.is.map((v) => v.toLowerCase())) }));
  const time = t.columns.findIndex((c) => c.type === 'date');
  const used = t.rows.filter((r) => {
    if (!where.every((w) => w.is.has(r[w.i].toLowerCase()))) return false;
    if (!q.from && !q.to) return true;
    const day = time < 0 ? null : dateOf(r[time]);
    return day !== null && (!q.from || day >= q.from) && (!q.to || day <= q.to);
  });
  const read = (rows: string[][], i: number) => (i < 0 ? rows.map(() => 1) : rows.flatMap((r) => numberOf(r[i]) ?? []));
  const agg: Agg = metric < 0 ? 'count' : q.agg;
  const result = { total: used.length ? clean(fold(agg, read(used, metric))) : null, other: compare >= 0 && used.length ? clean(fold(agg, read(used, compare))) : null, used: used.length, of: t.rows.length };
  if (by < 0) return { ...result, rows: [], groups: 0 };
  const groups = new Map<string, { name: string; rows: string[][] }>();
  const dated = t.columns[by].type === 'date';
  for (const r of used) {
    const day = dated ? dateOf(r[by]) : null;
    const name = dated ? (day ? spanOf(day, q.span ?? 'month') : '') : r[by];
    if (!name) continue;
    const key = name.toLowerCase();
    const group = groups.get(key);
    if (group) group.rows.push(r);
    else groups.set(key, { name, rows: [r] });
  }
  let rows = [...groups.values()].map((g): ChartRow => {
    const value = clean(fold(agg, read(g.rows, metric)));
    if (compare < 0) return { key: g.name, value };
    const other = clean(fold(agg, read(g.rows, compare)));
    return { key: g.name, value, other, gap: other ? clean((value - other) / other) : 0 };
  });
  if (q.only) rows = rows.filter((r) => (q.only === 'under' ? r.value < (r.other ?? 0) : r.value > (r.other ?? 0)));
  rows.sort((a, b) => (q.sort === 'time' ? a.key.localeCompare(b.key, 'en', { numeric: true }) : q.sort === 'low' ? a.value - b.value : b.value - a.value));
  const all = rows.length;
  if (q.top) rows = rows.slice(0, q.top);
  if (dated) rows = rows.map((r) => ({ ...r, key: spanName(r.key) }));
  return { ...result, rows, groups: all };
}

/** Words people use for a column that is called something else. */
const SAME: Record<string, string[]> = {
  revenue: ['sale', 'turnover', 'income', 'earning', 'money', 'earned', 'sold', 'made'],
  sale: ['revenue', 'turnover', 'income'],
  amount: ['sale', 'revenue', 'money', 'total'],
  target: ['goal', 'plan', 'quota', 'budget'],
  spend: ['cost', 'budget', 'spent', 'paid', 'money'],
  cost: ['spend', 'spent', 'expense'],
  unit: ['piece', 'quantity', 'qty', 'item'],
  region: ['area', 'territory', 'market', 'country', 'where'],
  customer: ['client', 'account', 'who'],
  product: ['item', 'article'],
  hour: ['time', 'long', 'fast', 'slow', 'quick', 'wait'],
  score: ['rating', 'satisfaction', 'happy'],
  topic: ['reason', 'subject', 'about', 'category'],
  month: ['monthly', 'date'],
  lead: ['contact', 'signup'],
  order: ['purchase'],
};
/** How well a column fits the words, 0 when it does not. */
function fit(name: string, asked: Set<string>) {
  const own = words(plain(name));
  let score = 0;
  for (const w of own) {
    if (asked.has(w)) score += 3;
    else if (SAME[w]?.some((s) => asked.has(stem(s)))) score += 1.5;
  }
  return score / Math.sqrt(own.length || 1);
}
const best = (columns: Column[], asked: Set<string>) => {
  const list = columns.map((c) => ({ c, score: fit(c.name, asked) })).filter((x) => x.score > 0);
  return list.sort((a, b) => b.score - a.score)[0];
};
const has = (text: string, pattern: RegExp) => pattern.test(text);

/** How likely it is that this question is about this table. */
export function matches(t: Table, question: string) {
  const asked = new Set(words(question));
  const names = t.columns.reduce((n, c) => n + (fit(c.name, asked) > 0 ? 1 : 0), 0);
  return names + valuesIn(t, question).length;
}

/** Cells of the table the question names, like "EMEA" or "Desk lamp". */
function valuesIn(t: Table, question: string) {
  const text = ` ${words(question).join(' ')} `;
  const found: { column: string; is: string[] }[] = [];
  t.columns.forEach((c, i) => {
    if (c.type !== 'text') return;
    const values = [...new Set(t.rows.map((r) => r[i]).filter(Boolean))];
    if (values.length > 200) return;
    const is = values.filter((v) => v.length > 1 && text.includes(` ${words(v).join(' ')} `));
    if (is.length) found.push({ column: c.name, is });
  });
  return found;
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const LONG_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** The part of the year a question names. Without a year it is the latest one in the table. */
function period(t: Table, question: string): { from?: string; to?: string; name?: string } {
  const time = t.columns.findIndex((c) => c.type === 'date');
  if (time < 0) return {};
  const days = t.rows.flatMap((r) => dateOf(r[time]) ?? []).sort();
  const last = days.at(-1);
  if (!last) return {};
  const text = question.toLowerCase();
  const year = /\b(20\d\d)\b/.exec(text)?.[1];
  const range = (from: string, months: number, name: string) => {
    const end = new Date(`${from}T00:00:00Z`);
    end.setUTCMonth(end.getUTCMonth() + months);
    end.setUTCDate(0);
    return { from, to: end.toISOString().slice(0, 10), name };
  };
  /** The newest year in which this month has rows. */
  const yearOf = (first: number, count: number) => {
    if (year) return year;
    const inside = days.filter((d) => +d.slice(5, 7) >= first && +d.slice(5, 7) < first + count);
    return (inside.at(-1) ?? last).slice(0, 4);
  };
  const quarter = /\bq([1-4])\b/.exec(text);
  if (quarter) {
    const first = (+quarter[1] - 1) * 3 + 1;
    const y = yearOf(first, 3);
    return range(`${y}-${String(first).padStart(2, '0')}-01`, 3, `Q${quarter[1]} ${y}`);
  }
  // "may" is also a word for "is allowed to", so it needs "in" before it.
  const month = LONG_MONTHS.findIndex((m) => new RegExp(m === 'may' || m === 'march' ? `\\b(in|for|of|since) ${m}\\b` : `\\b(${m}|${m.slice(0, 3)})\\b`).test(text));
  if (month >= 0) {
    const y = yearOf(month + 1, 1);
    return range(`${y}-${String(month + 1).padStart(2, '0')}-01`, 1, `${MONTH[month]} ${y}`);
  }
  if (/last month|latest month|this month/.test(text)) return range(`${last.slice(0, 7)}-01`, 1, spanName(last.slice(0, 7)));
  if (/last quarter|latest quarter|this quarter/.test(text)) {
    const q = Math.ceil(+last.slice(5, 7) / 3);
    return range(`${last.slice(0, 4)}-${String(q * 3 - 2).padStart(2, '0')}-01`, 3, `Q${q} ${last.slice(0, 4)}`);
  }
  return year && days.some((d) => d.startsWith(year)) ? range(`${year}-01-01`, 12, year) : {};
}

export type Understood = { query: Query; steps: Step[]; period?: string };

/** Turns a question into a query, or null when the table cannot answer it. */
export function understand(t: Table, question: string, before?: Query): Understood | null {
  const text = question.toLowerCase();
  const asked = new Set(words(question));
  const numbers = t.columns.filter((c) => c.type === 'number');
  const dates = t.columns.filter((c) => c.type === 'date');
  const labels = t.columns.filter((c) => c.type === 'text');
  const goal = numbers.find((c) => /target|goal|plan|quota|budget/i.test(c.name));
  const values = valuesIn(t, question);
  const when = period(t, question);

  const againstGoal = goal && has(text, /\b(target|goal|plan|quota|budget)s?\b|\bmiss(ed|ing)?\b|\bunder ?perform|\bbehind\b/);
  const measured = numbers.filter((c) => c !== goal);
  const named = best(measured, asked);
  const counting = has(text, /\bhow many\b|\bnumber of\b|\bcount\b/) && !named;
  const time = has(text, /\b(trend|over time|develop|month by month|per (day|week|month|quarter|year)|(dai|week|month|quarter|year)ly|by (day|week|month|quarter|year)|each (day|week|month|quarter|year)|every (day|week|month|quarter|year)|grow(th|n|ing)?|which (month|week|quarter|day|year)|(best|worst|busiest|slowest|strongest|weakest) (month|week|quarter|day|year))\b/);
  const label = labels.map((c) => ({ c, score: fit(c.name, asked) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score)[0];
  const follow = before && (values.length > 0 || when.from || time || label) && !named;

  if (!named && !counting && !againstGoal && !label && !time && !values.length && !follow) return null;

  const metric = follow ? before.metric : counting ? null : (named?.c.name ?? (againstGoal || time || label || values.length ? (measured.find((c) => c.unit === 'money') ?? measured[0])?.name : undefined) ?? null);
  let agg: Agg = follow ? before.agg : 'sum';
  if (has(text, /\baverage\b|\bmean\b|\bavg\b|\btypical/)) agg = 'avg';
  else if (!follow && metric && /score|rating|hours|rate$|days|age$|percent/i.test(metric)) agg = 'avg';
  if (!label && !time && has(text, /\b(largest|biggest|highest) single\b|\bmaximum\b/)) agg = 'max';
  if (!label && !time && has(text, /\bsmallest single\b|\bminimum\b/)) agg = 'min';
  if (metric === null) agg = 'count';

  let by: string | undefined = time ? dates[0]?.name : label?.c.name;
  // "Compare EMEA and APAC" names values, not the column.
  const several = values.find((v) => v.is.length > 1);
  if (!by && several) by = several.column;
  if (!by && againstGoal && !values.length) by = labels[0]?.name;
  if (!by && follow) by = before.by;
  // A column with a different text in every row is a name, not a group.
  const span: Span | undefined = by && t.columns.find((c) => c.name === by)?.type === 'date' ? (SPANS.find((s) => has(text, new RegExp(`\\b${s}(s|ly)?\\b${s === 'day' ? '|\\bdaily\\b' : ''}`))) ?? before?.span ?? 'month') : undefined;

  const lowest = has(text, /\b(lowest|worst|least|smallest|weakest|slowest|fewest|bottom|cheapest)\b/);
  const highest = has(text, /\b(highest|best|most|largest|biggest|strongest|top|busiest|fastest|leading)\b/);
  const picked = /\b(?:top|best|first|bottom|worst|last)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b/.exec(text)?.[1];
  const top = picked ? (NUMBER_WORDS[picked] ?? Number(picked)) : undefined;
  const only = againstGoal ? (has(text, /\bmiss(ed|ing)?\b|\bunder\b|\bbelow\b|\bbehind\b|\bshort of\b/) ? 'under' : has(text, /\bbeat\b|\bover\b|\babove\b|\bexceed|\bahead\b/) ? 'over' : undefined) : undefined;

  const query: Query = {
    metric,
    agg,
    where: follow && !values.length ? before.where : values,
    sort: span && !top && !lowest && !highest ? 'time' : lowest ? 'low' : 'high',
    ...(by && { by }),
    ...(span && { span }),
    ...(when.from ? { from: when.from, to: when.to } : follow && before.from ? { from: before.from, to: before.to } : {}),
    ...((againstGoal || (follow && before.compare)) && goal && { compare: goal.name }),
    ...(only && { only }),
    ...(top && { top }),
  };
  const steps: Step[] = [{ name: `Matched the question to ${metric ? plain(metric) : 'the number of rows'}${by ? ` by ${span ?? plain(by)}` : ''}`, ...(query.where.length && { detail: query.where.map((w) => w.is.join(', ')).join(', ') }) }];
  return { query, steps, ...(when.name && { period: when.name }) };
}

export function say(n: number, unit: Unit, short = false) {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (unit === 'percent') return `${sign}${trim(a, 1)}%`;
  const money = unit === 'money' ? '$' : '';
  if (short || a >= 1e6) {
    if (a >= 1e6) return `${sign}${money}${trim(a / 1e6, 2)}M`;
    if (a >= 1e4) return `${sign}${money}${trim(a / 1e3, 1)}K`;
  }
  return `${sign}${money}${trim(a, a < 100 && unit !== 'money' ? 1 : a < 100 ? 2 : 0)}`;
}
const trim = (n: number, digits: number) => n.toLocaleString('en-US', { maximumFractionDigits: digits });
export const share = (n: number) => `${trim(Math.abs(n) * 100, Math.abs(n) < 0.1 ? 1 : 0)}%`;
const list = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** Says the result in words, and picks the chart that goes with it. */
export function explain(t: Table, u: Understood, r: Result): { text: string; blocks: Block[]; next: string[] } {
  const { query: q } = u;
  const unit: Unit = q.metric ? (t.columns.find((c) => c.name === q.metric)?.unit ?? 'number') : 'number';
  const what = q.metric ? `${{ avg: 'average ', min: 'lowest ', max: 'highest ', sum: '', count: '' }[q.agg]}${plain(q.metric).toLowerCase()}` : 'rows';
  const where = q.where.length ? ` for ${list(q.where.flatMap((w) => w.is))}` : '';
  const when = u.period ? ` in ${u.period}` : '';
  const v = (n: number) => say(n, unit);
  const Title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (r.total === null) return { text: `No row fits that question${where}${when}. The table has ${r.of} rows, so try another name or period.`, blocks: [], next: suggest(t) };

  if (!r.rows.length) {
    if (q.only) return { text: `Nothing came in ${q.only} target${where}${when}. In total it was **${v(r.total)}** against a target of ${v(r.other ?? 0)}.`, blocks: [], next: suggest(t, q) };
    const goal = r.other ? ` The target was ${v(r.other)}, so it is **${share((r.total - r.other) / r.other)} ${r.total < r.other ? 'below' : 'above'}**.` : '';
    const text = q.metric ? `${Title(what)}${where}${when} is **${v(r.total)}**, from ${trim(r.used, 0)} rows.${goal}` : `There are **${trim(r.total, 0)}** rows${where}${when}.`;
    return { text, blocks: [], next: suggest(t, q) };
  }

  const group = q.span ?? plain(q.by ?? '').toLowerCase();
  const chart = { type: 'chart' as const, form: q.sort === 'time' ? ('line' as const) : ('bar' as const), title: `${Title(what)}${q.compare ? ` and ${plain(q.compare)}` : ''} by ${group}`, ...((where || when) && { note: Title(`${when} ${where}`.trim().replace(/\s+/g, ' ').replace(/^in /, '')) }), unit, names: (q.compare ? [Title(plain(q.metric ?? 'rows')), Title(plain(q.compare))] : [Title(q.metric ? plain(q.metric) : 'Rows')]) as [string, string?], rows: r.rows.slice(0, 40) };
  const lines: string[] = [];
  const [first, ...rest] = r.rows;
  const lastRow = r.rows.at(-1) ?? first;
  if (q.compare) {
    const gap = (row: ChartRow) => `**${row.key}** ${row.value < (row.other ?? 0) ? 'missed by' : 'is ahead by'} ${share(row.gap ?? 0)} (${v(row.value)} of ${v(row.other ?? 0)})`;
    if (q.only) lines.push(`${r.rows.length === r.groups && r.groups > 0 ? `${Title(count(r.groups, group))} ${r.groups === 1 ? 'is' : 'are'} ${q.only} target${when}${where}` : `The first ${r.rows.length}`}: ${list(r.rows.slice(0, 4).map(gap))}.`);
    else {
      const under = r.rows.filter((x) => x.value < (x.other ?? 0));
      lines.push(under.length ? `${under.length} of ${r.rows.length} came in under target${when}${where}. ${list([...under].sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0)).slice(0, 3).map(gap))}.` : `All ${r.rows.length} reached their target${when}${where}. ${gap(first)}.`);
    }
    if (r.other) lines.push(`Together it is **${v(r.total)}** against ${v(r.other)}, which is ${share((r.total - r.other) / r.other)} ${r.total < r.other ? 'below' : 'above'} target.`);
  } else if (q.sort === 'time') {
    const change = first.value ? (lastRow.value - first.value) / first.value : 0;
    const high = r.rows.reduce((a, b) => (b.value > a.value ? b : a));
    const low = r.rows.reduce((a, b) => (b.value < a.value ? b : a));
    lines.push(`${Title(what)}${where} went from ${v(first.value)} in ${first.key} to **${v(lastRow.value)}** in ${lastRow.key}, ${Math.abs(change) < 0.005 ? 'nearly the same' : `${change < 0 ? 'down' : 'up'} ${share(change)}`}.`);
    lines.push(`The highest was **${high.key}** with ${v(high.value)}, the lowest ${low.key} with ${v(low.value)}.`);
  } else {
    const part = q.agg === 'sum' || q.agg === 'count';
    lines.push(`**${first.key}** has the ${q.sort === 'low' ? 'lowest' : q.metric ? 'highest' : 'largest'} ${q.metric ? what : 'number'}${where}${when}, with **${v(first.value)}**${part && r.total ? ` (${share(first.value / r.total)} of everything)` : ''}.`);
    if (rest.length) lines.push(`${list(rest.slice(0, 3).map((x) => `${x.key} ${rest.length === 1 ? 'has' : 'with'} ${v(x.value)}`))} ${rest.length === 1 ? '' : 'follow'}`.trim().concat('.'));
    if (part) lines.push(`The total is ${v(r.total)}.`);
  }
  const table: Block = { type: 'table', title: chart.title, head: [Title(group), chart.names[0], ...(q.compare ? [chart.names[1] ?? '', 'Difference'] : [])], rows: r.rows.slice(0, 200).map((x) => [x.key, v(x.value), ...(q.compare ? [v(x.other ?? 0), `${(x.gap ?? 0) < 0 ? '-' : '+'}${share(x.gap ?? 0)}`] : [])]), numeric: [false, true, ...(q.compare ? [true, true] : [])] };
  return { text: lines.join(' '), blocks: r.rows.length > 1 && r.rows.length <= 40 ? [chart] : [table], next: suggest(t, q) };
}
const count = (n: number, word: string) => `${n} ${n === 1 ? word : word.endsWith('y') ? `${word.slice(0, -1)}ies` : `${word}s`}`;

/** Questions this table can answer, for the buttons under an answer. */
export function suggest(t: Table, done?: Query): string[] {
  const numbers = t.columns.filter((c) => c.type === 'number');
  const goal = numbers.find((c) => /target|goal|quota/i.test(c.name));
  const metric = numbers.find((c) => c !== goal);
  const labels = t.columns.filter((c) => c.type === 'text' && new Set(t.rows.map((r) => r[t.columns.indexOf(c)])).size <= 30);
  const time = t.columns.find((c) => c.type === 'date');
  const m = done?.metric ?? metric?.name;
  const out: string[] = [];
  if (m && goal && !done?.compare && labels[0]) out.push(`Which ${plain(labels[0].name).toLowerCase()}s missed the target?`);
  if (m && time && done?.sort !== 'time') out.push(`Show ${plain(m).toLowerCase()} by month`);
  for (const l of labels) if (m && l.name !== done?.by) out.push(`${plain(m).charAt(0).toUpperCase()}${plain(m).slice(1).toLowerCase()} by ${plain(l.name).toLowerCase()}`);
  return out.slice(0, 3);
}
