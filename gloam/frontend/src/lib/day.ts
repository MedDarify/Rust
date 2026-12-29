/** The hour for a place on the page. Between two stops the clock runs evenly. */
export function dayAt(stops: [at: number, hour: number][], y: number) {
  if (!stops.length) return 6.5;
  const i = stops.findIndex(([at]) => at > y);
  if (i === 0) return stops[0][1];
  if (i < 0) return stops[stops.length - 1][1];
  const [a, from] = stops[i - 1];
  const [b, to] = stops[i];
  return from + ((y - a) / (b - a)) * (to - from);
}
const SETS = 19.75;
/** Where the sun stands, as parts of the window from the bottom left. After it has set, the moon takes its place. */
export function sunAt(hour: number): { x: number; y: number } {
  const [from, to] = hour < SETS ? [5, SETS] : [SETS, 27];
  const t = (hour - from) / (to - from);
  return { x: 0.98 - t * (hour < SETS ? 0.9 : 0.5), y: Math.sin(Math.PI * t) * (hour < SETS ? 0.85 : 0.95) };
}
