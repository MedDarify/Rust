export type InvoiceStatus = 'OPEN' | 'PARTIAL' | 'PAID' | 'OVERDUE';

/** Days are "2026-12-26", so comparing text compares days. */
export function invoiceStatus(amount: number, paid: number, due: string, today: string): InvoiceStatus {
  if (paid >= amount) return 'PAID';
  if (due < today) return 'OVERDUE';
  return paid > 0 ? 'PARTIAL' : 'OPEN';
}
/** Accountants look at unpaid invoices by how late they are. */
export const AGES = ['Not due', '1–30 days', '31–60 days', 'Over 60 days'] as const;
export const ageOf = (daysLate: number) => AGES[daysLate <= 0 ? 0 : daysLate <= 30 ? 1 : daysLate <= 60 ? 2 : 3];

/** Rounds a price up to a whole dollar that keeps the wanted margin on the cost. */
export const priceFor = (cost: number, margin: number) => Math.ceil(cost / (1 - margin) / 100) * 100;
export const marginOf = (price: number, cost: number) => (price > 0 ? (price - cost) / price : 0);
export const usd = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents % 100 ? 2 : 0 });
