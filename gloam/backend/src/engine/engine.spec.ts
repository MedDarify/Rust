import { describe, expect, it } from 'vitest';
import type { DocBlock, Prefs } from '../views.js';
import { changeLocally } from './engine.service.js';
import { reply } from './local.js';
import type { Ask, ReadFile } from './types.js';

const prefs: Prefs = { tone: 'BALANCED', length: 'MEDIUM', instructions: '', showSteps: true, useMemory: true, model: '', accent: 'INK', sky: 'CLOCK', uses: [], welcomed: true };
const sales: ReadFile = { id: 's', name: 'sales-2026.csv', kind: 'SHEET', text: 'month,region,revenue,target\n2026-10,North,100,90\n2026-11,North,120,90\n2026-10,South,50,80\n2026-11,South,70,80' };
const tickets: ReadFile = { id: 't', name: 'support_tickets.csv', kind: 'SHEET', text: 'opened,topic,hours,status\n2026-11-02,Delivery,4,closed\n2026-11-03,Broken shade,9,open\n2026-11-04,Delivery,2,closed' };
const policy: ReadFile = { id: 'p', name: 'returns-policy.md', kind: 'DOC', text: '# Returns\n\nCustomers can send a lamp back within 45 days. The lamp must be clean and in its box.\n\nWe pay the parcel when the lamp arrived broken.' };
const ask = (question: string, more: Partial<Ask> = {}) => reply({ question, history: [], attached: [], library: [sales, tickets, policy], letters: [], last: null, prefs, memories: [], me: 'Mira Castell', workspace: 'Northlight', today: '2026-12-28', project: null, think: false, ...more });

describe('the built-in engine', () => {
  it('finds the right table by itself', () => {
    const r = ask('Which region missed the target?');
    expect(r.text).toContain('**South** missed by 25% ($120 of $160)');
    expect(r.sources[0].name).toBe('sales-2026.csv');
    expect(ask('How many hours do tickets take by topic?').sources[0].name).toBe('support_tickets.csv');
  });
  it('goes on with the same table', () => {
    const first = ask('Revenue by region');
    const next = ask('and in November?', { last: first.last });
    expect(next.text).toContain('Nov 2026');
    expect(next.text).toContain('**$120**');
  });
  it('quotes a file and says which', () => {
    const r = ask('How many days do customers have to send a lamp back?');
    expect(r.text).toContain('45 days');
    expect(r.sources[0]).toMatchObject({ fileId: 'p', quote: 'Customers can send a lamp back within 45 days.' });
  });
  it('sums up the file a person names', () => {
    expect(ask('Summarize the returns policy').text).toContain('45 days');
    expect(ask('Summarize this', { attached: [sales] }).blocks[0]).toMatchObject({ type: 'table', rows: [['revenue', '$340', '$85', '$50', '$120'], ['target', '$340', '$85', '$80', '$90']] });
  });
  it('does not guess', () => {
    expect(ask('Who won the world cup in 1998?').text).toMatch(/^I found nothing about this/);
    expect(ask('What is love?', { library: [] }).text).toContain('library is off');
  });
  it('keeps what it is told, unless memory is off', () => {
    expect(ask('Remember that our fiscal year starts in April').remember).toEqual(['Our fiscal year starts in April.']);
    expect(ask('Remember that I like tea', { prefs: { ...prefs, useMemory: false } }).remember).toBeUndefined();
  });
  it('draws, drafts, rewrites and counts', () => {
    expect(ask('Draw a picture of a red flower at night').blocks[0]).toMatchObject({ type: 'pictures', prompt: 'a red flower at night' });
    expect(ask('Write an email to the team about the new policy').blocks[0]).toMatchObject({ type: 'draft', title: 'New policy' });
    expect(ask('Shorten this: We really need to do this in order to ship on time, and it is very important.').text).toBe('We need to do this to ship on time, and it is important.');
    expect(ask('15% of 2,400').text).toBe('15% of 2,400 = **360**');
  });
  it('knows which letters wait', () => {
    const r = ask('Which emails need a reply?', { letters: [{ id: '1', name: 'Omar Reyes', subject: 'Contract', body: '', urgent: true }] });
    expect(r.text).toContain('the one from Omar Reyes is urgent');
  });
});

describe('changes to a document', () => {
  const blocks: DocBlock[] = [{ id: 'a', type: 'title', text: 'Plan' }, { id: 'b', type: 'text', text: 'We really want to do this in order to win.' }, { id: 'c', type: 'todo', text: 'Call Sam' }];
  it('proposes only what it changes', () => {
    expect(changeLocally(blocks, [], 'make it clearer').changes).toEqual([{ id: 'b', before: blocks[1].text, after: 'We want to do this to win.' }]);
    expect(changeLocally(blocks, ['a'], 'shorter').changes).toEqual([]);
    expect(changeLocally(blocks, [], 'translate to French').note).toContain('Claude');
  });
});
