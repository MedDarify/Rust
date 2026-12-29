export type Measured = { nominal: number; tolerance: number; value?: number | null };
/** A hair of slack, because 10.1 - 10 is 0.0999… for a computer. */
export const inside = (m: Measured) => m.value != null && Math.abs(m.value - m.nominal) <= m.tolerance + 1e-9;
export const verdict = (all: readonly Measured[]) => (all.length > 0 && all.every(inside) ? 'PASSED' : 'FAILED');
