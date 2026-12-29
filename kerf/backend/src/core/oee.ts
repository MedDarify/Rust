/** Minutes and parts of one machine over some time. */
export type Shift = { run: number; down: number; setup: number; ideal: number; good: number; scrap: number };
export const EMPTY: Shift = { run: 0, down: 0, setup: 0, ideal: 0, good: 0, scrap: 0 };

export const add = (a: Shift, b: Shift): Shift => ({ run: a.run + b.run, down: a.down + b.down, setup: a.setup + b.setup, ideal: a.ideal + b.ideal, good: a.good + b.good, scrap: a.scrap + b.scrap });

const ratio = (a: number, b: number) => (b > 0 ? Math.min(1, a / b) : 0);

/**
 * Overall equipment effectiveness: how much of the time a machine could have worked it made good parts at full speed.
 * Time without any work to do doesn't count against it.
 */
export function oee(s: Shift) {
  const availability = ratio(s.run, s.run + s.down + s.setup);
  const performance = ratio(s.ideal, s.run);
  const quality = ratio(s.good, s.good + s.scrap);
  return { availability, performance, quality, oee: availability * performance * quality };
}
