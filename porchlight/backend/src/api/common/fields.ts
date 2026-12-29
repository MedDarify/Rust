import { z } from 'zod';
import { isDay } from '../../core/time.js';

/** Pieces of request schemas, with messages for people. */
export const text = (what: string, max = 120) => z.string({ error: `Enter ${what}.` }).trim().min(1, `Enter ${what}.`).max(max, `Keep it under ${max} characters.`);
export const email = z.string({ error: 'Enter an email address.' }).trim().toLowerCase().max(200, 'That address is too long.').pipe(z.email('Enter an email address like name@example.com.'));
export const password = z.string({ error: 'Choose a password.' }).min(8, 'Use at least 8 characters.').max(200, 'Use at most 200 characters.');
export const pick = <T extends string>(values: readonly T[], message = 'Pick one from the list.') => z.enum(values as unknown as [T, ...T[]], { error: message });
export const id = (what: string) => z.uuid({ error: `Pick ${what}.` });
export const whole = (what: string, min: number, max: number) => z.coerce.number({ error: `Enter ${what} as a number.` }).int(`Enter ${what} as a whole number.`).min(min, `Use ${min} or more.`).max(max, `Use ${max} or less.`);
export const day = z.string({ error: 'Pick a day.' }).refine(isDay, 'Pick a day.');
export const moment = z.iso.datetime({ offset: true, error: 'Pick a time.' }).transform((t) => new Date(t));
export const page = z.coerce.number().int().min(0).max(10_000).catch(0);
export const search = z.string().trim().max(100).catch('');
/** An optional id in an address. Empty means "all". */
export const filterId = z.uuid().optional().catch(undefined);
/** For LIKE: % and _ are ordinary characters. */
export const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;
