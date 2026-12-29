import { describe, expect, it } from 'vitest';
import { calculate, explain, matches, say, understand } from './ask.js';
import { draft, toBlocks, toMarkdown, wantsDraft } from './drafts.js';
import { change, four, recipe } from './pictures.js';
import { creditsFor } from './plans.js';
import { nextRun } from './schedule.js';
import { sum } from './sums.js';
import { dateOf, numberOf, parseCsv, readTable } from './table.js';
import { bestSentence, improve, search, sentences, shorten, summary, titleOf } from './text.js';
import { reply, sort } from './triage.js';

const SALES = `month,region,product,units,revenue,target
2026-10,North,Desk lamp,10,1000,900
2026-10,South,Desk lamp,5,500,800
2026-11,North,Floor lamp,4,1200,1000
2026-11,South,Desk lamp,8,800,700
2026-12,North,Desk lamp,12,1200,1300
2026-12,South,Floor lamp,1,300,900
2025-12,South,Floor lamp,1,100,100`;
const table = readTable(SALES)!;
const ask = (q: string) => {
  const u = understand(table, q);
  if (!u) return null;
  const r = calculate(table, u.query);
  return { u, r, ...explain(table, u, r) };
};

describe('tables', () => {
  it('reads quotes, other separators and lines in a cell', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi""\nthere"\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"\nthere']]);
    expect(parseCsv('a;b;c\n1;2,5;3')[1]).toEqual(['1', '2,5', '3']);
  });
  it('knows numbers and dates, and what only looks like one', () => {
    expect(['$1,240.50', '(300)', '12%', '2,5', 'Q4', '1.2.3', ''].map(numberOf)).toEqual([1240.5, -300, 12, 2.5, null, null, null]);
    expect(['2026-12', '28/12/2026', '12/28/2026', '3 Oct 2026', '2026-02-30', 'Q4 2026'].map(dateOf)).toEqual(['2026-12-01', '2026-12-28', '2026-12-28', '2026-10-03', null, null]);
  });
  it('gives every column a type', () => {
    expect(table.columns.map((c) => [c.type, c.unit])).toEqual([['date', 'number'], ['text', 'number'], ['text', 'number'], ['number', 'number'], ['number', 'money'], ['number', 'money']]);
    expect(readTable('only one line')).toBeNull();
  });
});

describe('questions to a table', () => {
  it('finds who missed the target', () => {
    const a = ask('Which regions missed the target in Q4, and by how much?')!;
    expect(a.r.rows).toEqual([{ key: 'South', value: 1600, other: 2400, gap: -0.333333 }]);
    expect(a.r.total).toBe(5000);
    expect(a.text).toContain('**South** missed by 33% ($1,600 of $2,400)');
    expect(a.text).toContain('Q4 2026');
  });
  it('groups, filters and sorts', () => {
    expect(ask('revenue by product')!.r.rows.map((x) => [x.key, x.value])).toEqual([['Desk lamp', 3500], ['Floor lamp', 1600]]);
    expect(ask('sales in the South by product')!.r.rows.map((x) => x.value)).toEqual([1300, 400]);
    expect(ask('top 1 region by units')!.r.rows).toEqual([{ key: 'North', value: 26 }]);
    expect(ask('which product sold the least units')!.r.rows[0].key).toBe('Floor lamp');
  });
  it('follows time and picks a line', () => {
    const a = ask('Show revenue by month in 2026')!;
    expect(a.r.rows.map((x) => x.key)).toEqual(['Oct 2026', 'Nov 2026', 'Dec 2026']);
    expect(a.blocks[0]).toMatchObject({ type: 'chart', form: 'line' });
  });
  it('compares values it finds in the cells', () => {
    expect(ask('Compare North and South')!.r.rows.map((x) => x.key)).toEqual(['North', 'South']);
  });
  it('counts, averages and says when nothing fits', () => {
    expect(ask('how many rows are there for the North')!.r.total).toBe(3);
    expect(ask('average units')!.r.total).toBeCloseTo(41 / 7);
    expect(ask('revenue in 2026 for floor lamp in January')!.text).toContain('No row fits');
  });
  it('remembers the last question', () => {
    const first = understand(table, 'Which regions missed the target in Q4?')!;
    expect(understand(table, 'and in November?', first.query)!.query).toMatchObject({ metric: 'revenue', by: 'region', compare: 'target', from: '2026-11-01', to: '2026-11-30' });
  });
  it('leaves other questions alone', () => {
    expect(understand(table, 'What is our policy for returns?')).toBeNull();
    expect(matches(table, 'revenue by region')).toBeGreaterThan(matches(table, 'who wrote this'));
  });
  it('writes numbers the way people read them', () => {
    expect([say(1234567, 'money'), say(12.345, 'number'), say(9.5, 'money'), say(-3200, 'money'), say(12, 'percent')]).toEqual(['$1.23M', '12.3', '$9.5', '-$3,200', '12%']);
  });
});

describe('texts', () => {
  const policy = '# Returns\n\nCustomers can send a lamp back within 45 days. The lamp must be clean.\n\n# Shipping\n\nWe ship on weekdays. A parcel takes about 3.5 days, e.g. to Lyon.';
  it('cuts sentences without breaking numbers', () => {
    expect(sentences('It takes 3.5 days, e.g. to Lyon. We ship on Monday.')).toHaveLength(2);
  });
  it('finds the paragraph that answers', () => {
    const [hit] = search([{ id: '1', name: 'policy.md', text: policy }], 'How many days do customers have to send a lamp back?');
    expect(hit.text).toContain('45 days');
    expect(bestSentence(hit.text, 'how many days to send it back')).toContain('45 days');
    expect(search([{ id: '1', name: 'policy.md', text: policy }], 'giraffe')).toEqual([]);
  });
  it('makes a text shorter and plainer, and keeps its facts', () => {
    expect(improve('we really need this in order to ship ,due to the fact that it is late')).toBe('We need this to ship, because it is late.');
    expect(improve('The price is 1,240 dollars')).toBe('The price is 1,240 dollars');
    const long = 'We ship the spring release on January 20. It was a really long road. The goal is 2,000 new workspaces in the first month. Everyone is happy about it.';
    expect(shorten(long).length).toBeLessThan(long.length);
    expect(shorten(long)).toContain('2,000');
    expect(summary(long, 2)).toHaveLength(2);
  });
  it('names a chat after its first question', () => {
    expect(titleOf('can you write a mail to the team?')).toBe('Write a mail to the team');
  });
  it('works out sums', () => {
    expect([sum('What is 15% of 2,400?')?.value, sum('(3 + 4) * 12')?.value, sum('2^3 - 10')?.value]).toEqual([360, 84, -2]);
    expect([sum('What is new in 2026?'), sum('2026-12-28'), sum('1 / 0')].map((s) => s?.value ?? null)).toEqual([null, 1986, null]);
  });
});

describe('drafts', () => {
  it('understands what to write', () => {
    expect(wantsDraft('Write an email to the team about the new returns policy')).toEqual({ kind: 'email', topic: 'new returns policy', to: 'team' });
    expect(wantsDraft('Draft a spring launch plan')).toMatchObject({ kind: 'plan', topic: 'spring launch' });
    expect(wantsDraft('What is our launch plan?')).toBeNull();
  });
  it('goes to text and back', () => {
    const { blocks } = draft('plan', 'spring launch', '', 'Mira');
    const again = toBlocks(toMarkdown(blocks));
    expect(again.map((b) => [b.type, b.text, b.done])).toEqual(blocks.map((b) => [b.type, b.text, b.done]));
    expect(new Set(blocks.map((b) => b.id)).size).toBe(blocks.length);
  });
});

describe('mail', () => {
  const m = (subject: string, body: string, address = 'a@b.test') => ({ name: 'Omar Reyes', address, subject, body });
  it('sorts by what a letter wants', () => {
    expect(sort(m('Contract', 'Can we keep the cap at 5%?'))).toMatchObject({ label: 'REPLY', careful: 'it is about a contract' });
    expect(sort(m('Your weekly digest', 'Click? to unsubscribe'))).toMatchObject({ label: 'NEWS' });
    expect(sort(m('Office closed', 'The office is closed on Friday.'))).toMatchObject({ label: 'FYI' });
    expect(sort(m('Late', 'Can you help today?'))).toMatchObject({ urgent: true });
  });
  it('answers with the first name', () => {
    expect(reply(m('Invoice 22', 'When will you pay the invoice?'), 'Mira')).toMatch(/^Hello Omar,\n\n.*invoice.*\n\nBest regards,\nMira$/s);
  });
});

describe('pictures', () => {
  it('draws the same words the same way', () => {
    expect(recipe('a red flower at night', 3)).toEqual(recipe('a red flower at night', 3));
    expect(recipe('a red flower at night', 3)).toMatchObject({ form: 'BLOOM', colors: expect.arrayContaining(['#e5383b']) });
    expect(new Set(four('sea', 1).map((r) => r.seed)).size).toBe(4);
  });
  it('changes what was asked and nothing else', () => {
    const a = recipe('silver moon', 1);
    const b = change(a, 'make it darker')!;
    expect(b.light).toBeLessThan(a.light);
    expect({ ...b, light: a.light }).toEqual(a);
    expect(change(a, 'bananas')).toBeNull();
  });
});

describe('time and credits', () => {
  it('starts agents on the clock of the workspace, also when the clock changes', () => {
    const tz = 'Europe/Paris';
    expect(nextRun({ every: 'DAY', at: '09:00', weekday: 1 }, new Date('2026-03-28T09:00:00Z'), tz)?.toISOString()).toBe('2026-03-29T07:00:00.000Z');
    expect(nextRun({ every: 'WEEK', at: '09:00', weekday: 1 }, new Date('2026-12-28T08:00:00Z'), tz)?.toISOString()).toBe('2027-01-04T08:00:00.000Z');
    expect(nextRun({ every: 'HOUR', at: '09:00', weekday: 1 }, new Date('2026-12-28T08:10:00Z'), tz)?.toISOString()).toBe('2026-12-28T09:00:00.000Z');
    expect(nextRun({ every: 'MANUAL', at: '09:00', weekday: 1 }, new Date(), tz)).toBeNull();
  });
  it('counts credits by the price of the model', () => {
    expect([creditsFor('gloam-local', 9999, 9999), creditsFor('claude-opus-5-6', 1000, 500), creditsFor('claude-haiku-5-5', 10, 10)]).toEqual([1, 14, 1]);
  });
});
