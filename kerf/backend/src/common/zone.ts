import { addDays, dayOf } from '../core/time.js';

/** The time zone of the company. All days are days on its clock. */
export const zone = () => process.env.COMPANY_TIMEZONE ?? 'UTC';
export const today = () => dayOf(new Date(), zone());
export const daysAgo = (n: number) => addDays(today(), -n);
/** Reports over more than a quarter show weeks instead of days. */
export const bucket = (days: number) => (days > 120 ? 'week' : 'day');
/** For LIKE: % and _ are ordinary characters. */
export const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;
