const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const usd = (cents: number) => (cents % 100 === 0 ? whole : exact).format(cents / 100);

export const claimNo = (n: number) => `CLM-${40_000 + n}`;
export const labNo = (n: number) => `LAB-${20_000 + n}`;
export const mrn = (n: number) => `MRN ${String(700_000 + n)}`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/** Change in percent, or null when there is nothing to compare with. */
export const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);
export const percent = (part: number, all: number) => (all > 0 ? Math.round((part / all) * 1000) / 10 : 0);
