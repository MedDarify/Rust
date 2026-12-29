import { describe, expect, it } from 'vitest';
import type { Hours } from '../shared/events.js';
import { allowedAt, freeSlots, hourName, isOpen, slotName } from './calendar.js';
import { choice, details, says, wish } from './understand.js';
import { rank, sentence, similar } from './words.js';

const TZ = 'America/New_York';
const work = { from: 8 * 60, to: 17 * 60 };
const hours: Hours = [null, work, work, work, work, work, { from: 540, to: 780 }];
/** Tuesday, 10:20 AM in New York. */
const now = new Date('2026-06-02T14:20:00Z');

describe('the calendar', () => {
  it('knows when the shop is open', () => {
    expect(isOpen(now, hours, TZ)).toBe(true);
    expect(isOpen(new Date('2026-06-02T23:00:00Z'), hours, TZ)).toBe(false);
    expect(isOpen(new Date('2026-06-07T14:20:00Z'), hours, TZ)).toBe(false); // Sunday
  });
  it('offers times that are free, inside opening hours and not too soon', () => {
    expect(freeSlots(now, hours, TZ, []).map((s) => s.label)).toEqual(['today at 2 PM', 'tomorrow at 8 AM', 'tomorrow at 12 PM']);
    const busy = [{ start: new Date('2026-06-02T18:00:00Z'), end: new Date('2026-06-02T18:45:00Z') }];
    expect(freeSlots(now, hours, TZ, busy)[0].label).toBe('today at 4 PM'); // 3 PM is too close to the visit at 2
  });
  it('skips closed days, also over a change of the clocks', () => {
    const friday = new Date('2026-10-30T21:30:00Z');
    expect(freeSlots(friday, hours, TZ, []).map((s) => s.label)).toEqual(['tomorrow at 9 AM', 'tomorrow at 12 PM', 'Monday at 8 AM']);
    expect(freeSlots(friday, hours, TZ, [])[2].start).toBe('2026-11-02T13:00:00.000Z'); // winter time
  });
  it('says times the way people do', () => {
    expect([hourName(0), hourName(570), hourName(720), hourName(1020)]).toEqual(['12 AM', '9:30 AM', '12 PM', '5 PM']);
    expect(slotName(new Date('2026-06-14T13:00:00Z'), now, TZ)).toBe('June 14 at 9 AM');
  });
  it('holds texts back at night', () => {
    const rules = { from: 540, to: 1140 };
    expect(allowedAt(now, rules, TZ)).toBe(now);
    expect(allowedAt(new Date('2026-06-03T02:00:00Z'), rules, TZ).toISOString()).toBe('2026-06-03T13:00:00.000Z');
    expect(allowedAt(new Date('2026-06-03T09:00:00Z'), rules, TZ).toISOString()).toBe('2026-06-03T13:00:00.000Z');
  });
});

describe('understanding a line', () => {
  it('takes down names, numbers and facts', () => {
    const d = details("Hi, I'm Alice Moreno, call me at (561) 555-0148. The patio is 4 by 6 meters at 12 Orchard Lane, by early May. I can spend $4,500.");
    expect(d).toMatchObject({ name: 'Alice Moreno', phone: '(561) 555-0148' });
    expect(Object.fromEntries(d.facts.map((f) => [f.label, f.value]))).toEqual({ Budget: '$4,500', Size: '4 by 6 meters', Address: '12 Orchard Lane', Date: 'Early May' });
  });
  it('does not make up a name or a number', () => {
    expect(details("I'm looking for someone to cut 3 trees")).toEqual({ facts: [] });
    expect(details('We have 1200 plants')).toEqual({ facts: [] });
  });
  it('finds the wish', () => {
    expect(wish("Hello! I'd like to have a stone patio in the back yard. Is that possible?")).toBe('a stone patio in the back yard');
    expect(wish('What are your hours?')).toBeNull();
  });
  it('hears what people mean', () => {
    expect(says.price('How much would that be?')).toBe(true);
    expect(says.stop('Please stop texting me')).toBe(true);
    expect(says.robot('Am I talking to a real person?')).toBe(true);
    expect(says.person('Could someone call me back')).toBe(true);
    expect(says.visit('When can you come?')).toBe(true);
    expect(says.price('The hedge is high')).toBe(false);
  });
  it('knows which time was chosen', () => {
    const offered = ['tomorrow at 8 AM', 'tomorrow at 1 PM', 'Friday at 10 AM'].map((label, i) => ({ label, start: String(i) }));
    const pick = (t: string) => choice(t, offered)?.label;
    expect(pick('Friday is good')).toBe('Friday at 10 AM');
    expect(pick('tomorrow at 1')).toBe('tomorrow at 1 PM');
    expect(pick('the 10 o clock one')).toBe('Friday at 10 AM');
    expect(pick('tomorrow afternoon please')).toBe('tomorrow at 1 PM');
    expect(pick('The second one')).toBe('tomorrow at 1 PM');
    expect(pick('None of them')).toBeUndefined();
    expect(pick('What does it cost?')).toBeUndefined();
  });
});

describe('finding an answer', () => {
  const list = ['What are your opening hours?', 'How can I pay?', 'Do you take away the old lawn?', 'Are you insured?'];
  const best = (q: string) => rank(q, list, (x) => [x])[0];
  it('finds the same question in other words', () => {
    expect(best('when do you close').item).toBe(list[0]);
    expect(best('do you take cards').item).toBe(list[1]);
    expect(best('will you remove my old grass').item).toBe(list[2]);
    expect(best('are you licensed').item).toBe(list[3]);
  });
  it('is not sure about something else', () => {
    expect(best('Do you build ponds?')?.score ?? 0).toBeLessThan(0.5);
    expect(similar('Do you work on weekends?', 'Can someone come on a Saturday?')).toBeGreaterThan(0.5);
    expect(similar('Do you work on weekends?', 'Do you plant trees?')).toBeLessThan(0.3);
  });
  it('ends a sentence once', () => {
    expect([sentence('a new  lawn'), sentence('Really?')]).toEqual(['A new lawn.', 'Really?']);
  });
});
