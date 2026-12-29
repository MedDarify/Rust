import type { Column, Unit } from '../views.js';

/** Reads a CSV file: quotes, quotes in quotes, and lines inside a cell. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const first = clean.slice(0, clean.indexOf('\n') === -1 ? undefined : clean.indexOf('\n'));
  const count = (c: string) => first.split(c).length;
  const cut = [',', ';', '\t', '|'].reduce((best, c) => (count(c) > count(best) ? c : best), ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
    row = [];
    cell = '';
  };
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (clean[i + 1] === '"') cell += clean[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (c === cut) {
      row.push(cell);
      cell = '';
    } else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  endRow();
  return rows;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const two = (n: number) => String(n).padStart(2, '0');

/** "1,240.50", "$1 240", "(300)" and "12%" are numbers. A phone number or "Q4" is not. */
export function numberOf(text: string): number | null {
  const bare = text.replace(/[$€£¥\s\u00a0']/g, '').replace(/^\((.+)\)$/, '-$1').replace(/%$/, '');
  if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(bare)) return Number(bare.replaceAll(',', ''));
  if (/^[-+]?(\d+(\.\d+)?|\.\d+)$/.test(bare)) return Number(bare);
  // 12,5 as people write it in much of Europe
  if (/^[-+]?\d+,\d{1,2}$/.test(bare)) return Number(bare.replace(',', '.'));
  return null;
}

/** A day as "2026-12-28". A month alone becomes its first day. */
export function dateOf(text: string): string | null {
  const t = text.trim().toLowerCase();
  let m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?(?:[t ]\d{1,2}:.*)?$/.exec(t);
  if (m) return make(+m[1], +m[2], +(m[3] ?? 1));
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(t);
  if (m) return +m[2] > 12 ? make(+m[3], +m[1], +m[2]) : make(+m[3], +m[2], +m[1]);
  m = /^(?:(\d{1,2})\s+)?([a-z]{3,9})\.?,?\s+(\d{4})$/.exec(t);
  if (m) return make(+m[3], MONTHS.indexOf(m[2].slice(0, 3)) + 1, +(m[1] ?? 1));
  return null;
}
function make(year: number, month: number, day: number) {
  const text = `${year}-${two(month)}-${two(day)}`;
  const time = Date.parse(`${text}T00:00:00Z`);
  return month >= 1 && month <= 12 && year > 1000 && !Number.isNaN(time) && new Date(time).toISOString().startsWith(text) ? text : null;
}

export type Table = { columns: Column[]; rows: string[][] };

const MONEY = /revenue|sales|amount|price|cost|spend|budget|target|income|profit|value|total|fee|salary|turnover/i;
function unitOf(name: string, cells: string[]): Unit {
  if (cells.some((c) => c.endsWith('%')) || /percent|rate$|share|%/i.test(name)) return 'percent';
  return cells.some((c) => /[$€£]/.test(c)) || (MONEY.test(name) && !/unit|count|number|qty/i.test(name)) ? 'money' : 'number';
}

/** The first row holds the names. A column is a number or a date when nearly all of its cells are. */
export function readTable(text: string): Table | null {
  const [head, ...rows] = parseCsv(text);
  if (!head || head.length < 2 || !rows.length) return null;
  const names = head.map((h, i) => h || `Column ${i + 1}`);
  const full = rows.map((r) => names.map((_, i) => r[i] ?? ''));
  const columns = names.map((name, i): Column => {
    const cells = full.map((r) => r[i]).filter(Boolean);
    const most = (test: (c: string) => unknown) => cells.length > 0 && cells.filter((c) => test(c) !== null).length >= cells.length * 0.9;
    // Ids and years look like numbers, but nobody adds them up.
    const type = most(dateOf) ? 'date' : most(numberOf) && !/(^|[_\s])(id|no|number|year|zip|phone)$/i.test(name) ? 'number' : 'text';
    return { name, type, unit: type === 'number' ? unitOf(name, cells) : 'number', filled: cells.length };
  });
  return { columns, rows: full };
}

/** "revenue_usd" is shown as "revenue usd". */
export const plain = (name: string) => name.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
