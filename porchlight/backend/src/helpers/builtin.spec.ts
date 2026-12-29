import { describe, expect, it } from 'vitest';
import type { AnswerKnowledge, Channel, Heard, HelperKnowledge, Memory, ReplyData, ShopKnowledge } from '../shared/events.js';
import { answer } from './builtin.js';

const shop: ShopKnowledge = {
  name: 'Fernhill Gardens', owner: 'Nora', phone: '', about: '', timezone: 'UTC', hours: [], paused: false,
  info: [
    { topic: 'weekend opening hours', text: 'We work on Saturdays from 9 AM to 1 PM and are closed on Sundays.', source: 'The opening hours on your website' },
    { topic: 'patio terrace paving stone', text: 'We build patios from natural stone and from pavers.', source: 'The services page on your website' },
  ],
};
const helper: HelperKnowledge = { id: 'chat', on: true, greeting: 'Hi, this is the AI helper of Fernhill Gardens.', signature: 'Your AI helper', book: true, askContact: true, hoursBefore: 24 };
const answers: AnswerKnowledge[] = [
  { id: 'a1', question: 'How can I pay?', text: 'You can pay by card, bank transfer or cash.', quotes: ['Do you take credit cards?'] },
  { id: 'a2', question: 'Which towns do you serve?', text: 'We work within 25 miles of Fernhill.', quotes: ['Do you come to Ashford?'] },
];
const free = ['tomorrow at 9 AM', 'tomorrow at 1 PM', 'Friday at 10 AM'].map((label, i) => ({ label, start: `2026-06-0${i + 3}T09:00:00.000Z` }));

/** Plays a whole talk. */
function talk(lines: string[], channel: Channel = 'CHAT', change: Partial<HelperKnowledge> = {}) {
  const history: Heard['data']['history'] = [];
  const person: Heard['data']['person'] = { name: null, phone: channel === 'PHONE' ? '(561) 555-0100' : null, email: null };
  let memory: Memory = {};
  return lines.map((text, i): ReplyData => {
    const r = answer({ conversationId: 'c', messageId: String(i), channel, text, history: [...history], memory, person: { ...person }, free }, { shop, helper: { ...helper, ...change }, answers });
    memory = r.memory;
    history.push({ who: 'PERSON', text }, { who: 'HELPER', text: r.text });
    Object.assign(person, Object.fromEntries(Object.entries(r.learned ?? {}).filter(([k]) => k in person)));
    return r;
  });
}

describe('the built-in helper', () => {
  it('says that it is an AI, and answers with approved words', () => {
    const [a, b] = talk(['Do you take credit cards?', 'Am I talking to a real person?']);
    expect(a.text).toMatch(/^Hi, this is the AI helper of Fernhill Gardens\. You can pay by card/);
    expect(a.answerId).toBe('a1');
    expect(b.text).toContain('I am an AI helper');
  });
  it('takes a wish, the details and books a visit', () => {
    const [a, b, c, d, e] = talk(["Hello, I'd like a stone patio behind the house", 'About 4 by 6 meters, before May', 'Friday would be good', 'Alice Moreno', 'alice@example.com']);
    expect(a).toMatchObject({ learned: { want: 'a stone patio behind the house' } });
    expect(b.learned?.facts).toEqual([{ label: 'Size', value: '4 by 6 meters' }, { label: 'Date', value: 'May' }]);
    expect(b.text).toContain('tomorrow at 9 AM, tomorrow at 1 PM or Friday at 10 AM');
    expect(c).toMatchObject({ book: { start: free[2].start, title: 'A stone patio behind the house' } });
    expect(c.text).toContain('May I have your name?');
    expect(d).toMatchObject({ learned: { name: 'Alice Moreno' } });
    expect(d.text).toContain('phone number or email');
    expect(e.text).toContain('See you Friday at 10 AM.');
  });
  it('never gives a price', () => {
    const [a] = talk(['How much is a new lawn?']);
    expect(a.text).toContain('Nora gives all the prices personally');
    expect(a.text).not.toMatch(/[$€£]/);
    expect(a.handover?.step).toBe('Call them with a price');
  });
  it('asks the owner about something new, with a suggestion from the website', () => {
    const [a] = talk(['Can someone come out on a Saturday?', 'Kim']);
    expect(a.question).toMatchObject({ text: 'Can someone come out on a Saturday?', suggestion: shop.info[0].text, source: 'The opening hours on your website' });
    expect(a.text).not.toContain('9 AM to 1 PM'); // not approved yet
    const [b] = talk(['Do you also repair fountains?']);
    expect(b.question).toMatchObject({ suggestion: '' });
  });
  it('leaves people alone who ask for it', () => {
    expect(talk(['Please stop texting me'])[0]).toMatchObject({ leaveAlone: true, end: true });
  });
  it('does not book when it may not', () => {
    const [a] = talk(['When can you come and have a look?'], 'PHONE', { book: false });
    expect(a.handover?.step).toBe('Plan a visit with them');
    expect(a.text).not.toContain('free times');
  });
  it('writes an email like an email', () => {
    const [a] = talk(['Hi, my name is Paul Ortega. How can I pay?'], 'EMAIL');
    expect(a.text).toMatch(/^Hi Paul,\n\n[\s\S]*card[\s\S]*\n\nYour AI helper$/);
  });
  it('gives up politely when it does not understand', () => {
    const r = talk(['purple monkey', 'bananas maybe', 'thanks']);
    expect(r[1].handover?.step).toBe('Call them back');
    expect(r[2].end ?? false).toBe(true);
  });
});
