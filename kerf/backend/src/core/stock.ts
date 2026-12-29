export type Level = 'OK' | 'LOW' | 'OUT';
export type Shelf = { onHand: number; reserved: number; held: number; reorderAt: number };

/** What is on the shelf, not promised to a work order and not on hold. */
export const free = (s: Omit<Shelf, 'reorderAt'>) => round(s.onHand - s.reserved - s.held);
export function level(s: Shelf): Level {
  if (free(s) <= 0 && s.reorderAt > 0) return 'OUT';
  return free(s) < s.reorderAt ? 'LOW' : 'OK';
}
/** Sheets are cut and bars are sawn, so amounts have fractions, but never more than three digits. */
export const round = (n: number) => Math.round(n * 1000) / 1000;

export function daysLeft(freeStock: number, usedInPeriod: number, period: number) {
  if (usedInPeriod <= 0) return null;
  return Math.max(0, Math.floor(freeStock / (usedInPeriod / period)));
}

/** How much to buy: enough whole packs to get back above the reorder point. */
export function toOrder(freeStock: number, onOrder: number, reorderAt: number, pack: number) {
  const short = reorderAt - (freeStock + onOrder);
  return short <= 0 || pack <= 0 ? 0 : Math.ceil((short + pack / 2) / pack) * pack;
}

export type Take = { lotId: string; qty: number };
/** Oldest lot first. Null when there isn't enough. */
export function takeOldest(lots: readonly { id: string; qty: number }[], qty: number): Take[] | null {
  const takes: Take[] = [];
  let left = qty;
  for (const lot of lots) {
    if (left <= 0) break;
    const take = Math.min(lot.qty, left);
    if (take > 0) takes.push({ lotId: lot.id, qty: round(take) });
    left = round(left - take);
  }
  return left > 0 ? null : takes;
}
