import { describe, expect, it } from 'vitest';
import { random } from '../../core/random.js';
import { rank } from '../../core/words.js';
import { answer, type Team } from '../../helpers/builtin.js';
import { play } from './play.js';
import { ANSWERS, BUSINESSES, CALLBACKS, INFO, letter, NAME, OPEN, PRICES, REASONS, WISHES } from './shop.js';

const answers = ANSWERS.map((a, i) => ({ id: String(i), question: a.question, text: a.text, quotes: a.ask }));
const team: Team = { shop: { name: NAME, owner: 'Nora', phone: '', about: '', timezone: 'UTC', hours: [], info: INFO, paused: false }, helper: { id: 'chat', on: true, greeting: 'Hi.', signature: '', book: true, askContact: true, hoursBefore: 24 }, answers };
const free = ['tomorrow at 9 AM', 'Friday at 1 PM', 'Monday at 8 AM'].map((label, i) => ({ label, start: `2026-06-0${i + 3}T09:00:00.000Z` }));
const ask = (text: string) => answer({ conversationId: '', messageId: '', channel: 'CHAT', text, history: [], memory: {}, person: { name: null, phone: null, email: null }, free }, team);

describe('the sample shop', () => {
  it('finds the right answer for every way to ask', () => {
    for (const a of answers) for (const q of [a.question, ...a.quotes]) expect(rank(q, answers, (x) => [x.question, ...x.quotes])[0].item.question, q).toBe(a.question);
    for (const a of answers) for (const q of [a.question, ...a.quotes]) expect(ask(q).answerId, q).toBe(a.id);
  });
  it('has questions that nobody has answered yet', () => {
    for (const q of OPEN) expect(ask(q).question?.text, q).toBe(q);
  });
  it('leaves prices and calls to the owner', () => {
    for (const q of [...PRICES, ...CALLBACKS]) expect(ask(q).handover, q).toBeTruthy();
  });
  it('books a visit for every wish', () => {
    for (const w of WISHES) for (const say of w.say) {
      const p = play('PHONE', { lines: [say, w.more[0].replace('{size}', '4 by 5').replace('{date}', 'June').replace('{street}', '3 Mill Lane')], bye: 'Thank you, that is all.' }, { name: 'Alice Moreno', phone: '(561) 555-0100', email: 'a@example.com', known: false }, team, free, () => '', random(say));
      expect(p.outcome, say).toBe('BOOKED');
      expect(p.learned.name, say).toBe('Alice Moreno');
      expect(p.learned.want, say).toBeTruthy();
    }
  });
  it('writes a letter for every kind of business', () => {
    for (const [name, trade, place] of BUSINESSES) {
      expect(REASONS[trade]).toBeTruthy();
      expect(letter(name, trade, place).body).not.toContain('undefined');
    }
  });
});
