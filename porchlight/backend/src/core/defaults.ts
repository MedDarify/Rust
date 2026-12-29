import { HELPERS, type HelperId, type Hours } from '../shared/events.js';
import type { Alerts, HelperSettings, PlanId, Rules } from '../views.js';

/** How a new shop starts. */
const day = { from: 8 * 60, to: 17 * 60 };
export const HOURS: Hours = [null, day, day, day, day, day, null];
export const RULES: Rules = { from: 9 * 60, to: 19 * 60, maxTries: 3, outreach: 'ASK' };
export const ALERTS: Alerts = { waiting: ['SCREEN', 'TEXT'], answers: ['SCREEN'], visits: ['SCREEN'] };

export function helperSettings(id: HelperId, shop: string): HelperSettings {
  const base = { greeting: '', signature: `The AI helper of ${shop}`, book: true, askContact: true, hoursBefore: 24 };
  if (id === 'phone') return { ...base, greeting: `Hello, this is the AI helper of ${shop}.` };
  if (id === 'chat') return { ...base, greeting: `Hi, I am the AI helper of ${shop}.` };
  if (id === 'email') return { ...base, greeting: `Hello, this is the AI helper of ${shop}. Thank you for your message.` };
  return base;
}
export const allHelpers = (shop: string) => HELPERS.map((id) => ({ id, on: true, settings: helperSettings(id, shop) }));

/** What a plan allows in a month. There is nothing to pay here, the limits only show how plans would work. */
export const PLANS: Record<PlanId, { members: number; talks: number }> = {
  SOLO: { members: 1, talks: 200 },
  SHOP: { members: 5, talks: 1000 },
  BUSY: { members: 25, talks: 5000 },
};
/** Who picks up the phone speaks first. */
export const pickUp = (greeting: string) => `${greeting} What can we do for you?`.trim();
