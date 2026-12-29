import { allowedAt } from '../core/calendar.js';
import type { OrderKind, RulesKnowledge } from '../shared/events.js';

export type Check = { kind: OrderKind; personId: string | null; to: string };
export type Verdict = { do: 'SEND' } | { do: 'WAIT'; until: Date } | { do: 'STOP'; why: string };

const digits = (t: string) => t.replace(/\D/g, '');
const same = (a: string, b: string) => a === b || (digits(a).length >= 9 && !a.includes('@') && !b.includes('@') && digits(a).slice(-9) === digits(b).slice(-9));

/** May this text or email go out now? */
export function verdict(job: Check, now: Date, shop: { timezone: string; paused: boolean }, rules: RulesKnowledge, before: number): Verdict {
  // The shop itself always hears from its helpers, and an answer in a running talk is never late.
  if (job.kind === 'ALERT') return { do: 'SEND' };
  if (job.kind !== 'REPLY' && rules.alone.some((a) => a === job.personId || same(a, job.to))) return { do: 'STOP', why: 'This person wants to be left alone.' };
  if (job.kind === 'REPLY') return { do: 'SEND' };
  if (job.kind === 'OUTREACH' && before >= rules.maxTries) return { do: 'STOP', why: `There were already ${before} letters without an answer.` };
  if (shop.paused) return { do: 'WAIT', until: new Date(now.getTime() + 30_000) };
  const until = allowedAt(now, rules, shop.timezone);
  return until > now ? { do: 'WAIT', until } : { do: 'SEND' };
}
