import { z } from 'zod';
import { isDay } from '../core/time.js';

/** Pieces of request schemas, with messages for people. Swagger shows the same rules. */
export const text = (what: string, max = 120) => z.string({ error: `Enter ${what}.` }).trim().min(1, `Enter ${what}.`).max(max, `Keep it under ${max} characters.`);
export const note = (max = 500) => z.string().trim().max(max, `Keep it under ${max} characters.`).default('');
export const email = z.string({ error: 'Enter an email address.' }).trim().toLowerCase().max(200, 'That address is too long.').regex(/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/, 'Enter an email address like name@example.com.');
export const password = z.string({ error: 'Choose a password.' }).min(8, 'Use at least 8 characters.').max(200, 'Use at most 200 characters.');
export const pick = <T extends string>(values: readonly T[], message = 'Pick one from the list.') => z.enum(values as unknown as [T, ...T[]], { error: message });
export const id = (what: string) => z.guid({ error: `Pick ${what}.` });
export const whole = (what: string, min: number, max: number) => z.number({ error: `Enter ${what} as a number.` }).int(`Enter ${what} as a whole number.`).min(min, `Use ${min} or more.`).max(max, `Use ${max.toLocaleString('en-US')} or less.`);
export const amount = (what: string, max = 1_000_000) => z.number({ error: `Enter ${what} as a number.` }).min(0, 'Use zero or more.').max(max, `Use ${max.toLocaleString('en-US')} or less.`);
/** Cents, up to ten million dollars. */
export const cents = (what: string, min = 1) => whole(what, min, 1_000_000_000);
export const day = z.string({ error: 'Pick a day.' }).refine(isDay, 'Pick a day.');
export const moment = z.iso.datetime({ offset: true, error: 'Pick a time.' });

/* For the address. Nonsense there means the first page or no filter, not an error. */
export const page = z.coerce.number().int().min(0).max(10_000).catch(0).describe('The first page is 0');
export const search = z.string().trim().max(100).catch('').describe('Words to look for');
export const filter = <T extends string>(...values: T[]) => z.enum(['', ...values] as [string, ...string[]]).catch('').describe('Empty for all');
export const days = z.coerce.number().refine((n) => [7, 30, 90, 365].includes(n)).catch(30).describe('7, 30, 90 or 365');
