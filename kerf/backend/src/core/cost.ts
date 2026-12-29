/** Money is whole cents. */
export const LABOR_RATE = 38_00;
export const OVERHEAD = 0.18;

export type Money = { material: number; labor: number; machine: number; overhead: number; total: number };
export type Work = { minutes: number; hourlyRate: number };

/** What a job costs: the material, plus people and machines by the hour, plus a share of everything else. */
export function jobCost(material: number, work: readonly Work[]): Money {
  const labor = Math.round(work.reduce((sum, w) => sum + (w.minutes / 60) * LABOR_RATE, 0));
  const machine = Math.round(work.reduce((sum, w) => sum + (w.minutes / 60) * w.hourlyRate, 0));
  const overhead = Math.round((labor + machine) * OVERHEAD);
  return { material, labor, machine, overhead, total: material + labor + machine + overhead };
}
export const plannedMinutes = (setup: number, run: number, qty: number) => setup + run * qty;
export const addMoney = (a: Money, b: Money): Money => ({ material: a.material + b.material, labor: a.labor + b.labor, machine: a.machine + b.machine, overhead: a.overhead + b.overhead, total: a.total + b.total });
export const NO_MONEY: Money = { material: 0, labor: 0, machine: 0, overhead: 0, total: 0 };
