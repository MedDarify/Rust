import type { Prefs } from '../views.js';

export const PREFS: Prefs = { tone: 'BALANCED', length: 'MEDIUM', instructions: '', showSteps: true, useMemory: true, model: '', accent: 'INK', sky: 'CLOCK', uses: [], welcomed: false };
/** What a person can say they will use it for, on the first day. */
export const USES = ['numbers', 'writing', 'files', 'mail', 'pictures', 'automation'] as const;
export const prefsOf = (own: Partial<Prefs>): Prefs => ({ ...PREFS, ...own });
