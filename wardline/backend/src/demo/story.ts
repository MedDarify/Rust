import type { ClaimStatus, LabStatus, VisitStatus } from '../entities/index.js';
import { canDeny, DENIAL_REASONS } from '../core/claims.js';
import { type LAB_TESTS } from '../core/labs.js';
import { random } from '../core/random.js';
import { DAY, HOUR, MINUTE } from '../core/time.js';

/**
 * What happens to a sample visit, claim or lab order over time. Each one has its own fixed
 * story, made from its id. So the past can be written at once, and the demo clock can later
 * ask "where would this be by now?" and get the same story.
 */
const later = (d: Date, minutes: number) => new Date(d.getTime() + minutes * MINUTE);
const upTo = (d: Date, now: Date) => (d <= now ? d : null);

export function visitStory(id: string, startsAt: Date, minutes: number, now: Date) {
  const r = random(id);
  const confirmed = r.chance(0.72);
  const cancelled = r.chance(0.05);
  const missed = !cancelled && r.chance(confirmed ? 0.025 : 0.09);
  const cancelledAt = later(startsAt, -r.int(60, 40 * 60));
  // Around 11 and 15 o'clock the waiting room is full.
  const hour = startsAt.getUTCHours();
  const wait = r.int(3, 16) + (hour === 11 || hour === 15 ? r.int(4, 16) : 0);
  const checkedInAt = later(startsAt, -r.int(4, 14));
  const visitAt = later(checkedInAt, wait);
  const diagnostics = r.chance(0.34);
  const spent = Math.round(minutes * (0.7 + r.next() * 0.6));
  const diagnosticsAt = later(visitAt, spent);
  const checkoutAt = later(diagnosticsAt, diagnostics ? r.int(14, 45) : 0);
  const doneAt = later(checkoutAt, r.int(2, 9));
  const none = { checkedInAt: null, visitAt: null, diagnosticsAt: null, checkoutAt: null, doneAt: null, cancelledAt: null };
  if (cancelled && cancelledAt <= now) return { status: 'CANCELLED' as VisitStatus, ...none, cancelledAt };
  if (missed) return { status: (later(startsAt, 25) <= now ? 'NO_SHOW' : 'BOOKED') as VisitStatus, ...none };
  const status: VisitStatus = doneAt <= now ? 'DONE' : checkoutAt <= now ? 'CHECKOUT' : diagnostics && diagnosticsAt <= now ? 'DIAGNOSTICS' : visitAt <= now ? 'IN_VISIT' : checkedInAt <= now ? 'CHECKED_IN' : confirmed ? 'CONFIRMED' : 'BOOKED';
  return { status, checkedInAt: upTo(checkedInAt, now), visitAt: upTo(visitAt, now), diagnosticsAt: diagnostics ? upTo(diagnosticsAt, now) : null, checkoutAt: upTo(checkoutAt, now), doneAt: upTo(doneAt, now), cancelledAt: null };
}

export function claimStory({ id, serviceAt, amountCents, payer }: { id: string; serviceAt: Date; amountCents: number; payer: string }, now: Date) {
  const r = random(id);
  const lingers = r.chance(0.06); // nobody sends it until an agent notices
  const submittedAt = new Date(serviceAt.getTime() + (lingers ? r.int(9, 16) : r.int(4, 40) / 16) * DAY + r.int(0, 300) * MINUTE);
  const denied = r.chance(0.12) && canDeny(payer);
  const slow = r.chance(0.08);
  const decidedAt = new Date(submittedAt.getTime() + (slow ? r.int(45, 130) : r.int(8, 34)) * DAY + r.int(0, 540) * MINUTE);
  const reason = r.pick(DENIAL_REASONS);
  const appeals = r.chance(0.9);
  const appealedAt = new Date(decidedAt.getTime() + r.int(6, 24) * DAY);
  const answeredAt = new Date(appealedAt.getTime() + r.int(10, 30) * DAY);
  const won = r.chance(0.72);
  const appealBy = new Date(decidedAt.getTime() + 30 * DAY);
  const base = { status: 'DRAFT' as ClaimStatus, submittedAt: null as Date | null, decidedAt: null as Date | null, denialReason: null as string | null, appealBy: null as Date | null, appealed: false, paidAt: null as Date | null, paidCents: 0 };
  if (submittedAt > now) return base;
  if (decidedAt > now) return { ...base, status: 'SUBMITTED' as ClaimStatus, submittedAt };
  const paid = (at: Date) => ({ status: 'PAID' as ClaimStatus, decidedAt: at, paidAt: at, paidCents: amountCents });
  if (!denied) return { ...base, submittedAt, ...paid(decidedAt) };
  const denial = { ...base, submittedAt, denialReason: reason as string };
  if (!appeals || appealedAt > now) return { ...denial, status: 'DENIED' as ClaimStatus, decidedAt, appealBy };
  if (answeredAt > now) return { ...denial, status: 'APPEALED' as ClaimStatus, decidedAt, appealBy, appealed: true };
  return won ? { ...denial, appealed: true, ...paid(answeredAt) } : { ...denial, status: 'DENIED' as ClaimStatus, appealed: true, decidedAt: answeredAt, appealBy };
}

export function labStory(id: string, orderedAt: Date, test: (typeof LAB_TESTS)[number], now: Date) {
  const r = random(id);
  const collectedAt = later(orderedAt, r.int(8, 45));
  const inLabAt = later(collectedAt, r.int(10, 40));
  const resultedAt = new Date(inLabAt.getTime() + test.hours * HOUR * (0.6 + r.next() * 0.8));
  const odd = r.chance(0.16);
  const span = test.high - test.low;
  const raw = odd ? (test.low > 0 && r.chance(0.4) ? test.low - span * (0.05 + r.next() * 0.2) : test.high + span * (0.05 + r.next() * 0.5)) : test.low + span * (0.15 + r.next() * 0.7);
  const value = Math.round(raw * (span < 10 ? 100 : 1)) / (span < 10 ? 100 : 1);
  // Someone signs the ordinary ones quickly. The odd ones wait longer for a decision.
  const signedAt = new Date(resultedAt.getTime() + (odd ? r.int(20, 50) : r.int(1, 7)) * HOUR);
  const status: LabStatus = signedAt <= now ? 'SIGNED' : resultedAt <= now ? 'RESULTED' : inLabAt <= now ? 'IN_LAB' : collectedAt <= now ? 'COLLECTED' : 'ORDERED';
  return { status, collectedAt: upTo(collectedAt, now), inLabAt: upTo(inLabAt, now), resultedAt: upTo(resultedAt, now), signedAt: upTo(signedAt, now), value: resultedAt <= now ? value : null, comment: odd && signedAt <= now ? 'Repeat the test in two weeks.' : '' };
}
