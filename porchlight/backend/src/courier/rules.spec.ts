import { describe, expect, it } from 'vitest';
import { verdict } from './rules.js';

const shop = { timezone: 'UTC', paused: false };
const rules = { from: 540, to: 1140, maxTries: 3, alone: ['p-1', '(561) 555-0110', 'no@example.com'] };
const noon = new Date('2026-06-02T12:00:00Z');
const night = new Date('2026-06-02T23:00:00Z');
const job = (kind: 'REMINDER' | 'OUTREACH' | 'REPLY' | 'ALERT' | 'NEWS', to = 'a@example.com', personId: string | null = null) => ({ kind, to, personId });

describe('the rules of the courier', () => {
  it('waits for the morning', () => {
    expect(verdict(job('REMINDER'), noon, shop, rules, 0)).toEqual({ do: 'SEND' });
    expect(verdict(job('REMINDER'), night, shop, rules, 0)).toEqual({ do: 'WAIT', until: new Date('2026-06-03T09:00:00Z') });
    // Somebody who writes at night gets an answer at night, and the shop always hears from its helpers.
    expect(verdict(job('REPLY'), night, shop, rules, 0)).toEqual({ do: 'SEND' });
    expect(verdict(job('ALERT'), night, { ...shop, paused: true }, rules, 0)).toEqual({ do: 'SEND' });
  });
  it('never writes to people who want to be left alone', () => {
    for (const j of [job('REMINDER', 'x', 'p-1'), job('OUTREACH', 'no@example.com'), job('NEWS', '+1 561 555 0110')]) expect(verdict(j, noon, shop, rules, 0).do).toBe('STOP');
    expect(verdict(job('NEWS', '(561) 555-0119'), noon, shop, rules, 0).do).toBe('SEND');
  });
  it('gives up after a few letters, and holds everything during a break', () => {
    expect(verdict(job('OUTREACH'), noon, shop, rules, 2).do).toBe('SEND');
    expect(verdict(job('OUTREACH'), noon, shop, rules, 3).do).toBe('STOP');
    expect(verdict(job('REMINDER'), noon, { ...shop, paused: true }, rules, 0).do).toBe('WAIT');
  });
});
