import type { Point } from "./types";

/** Cuts a line where a truck is: what lies behind it, and what is still ahead. */
export function cutAt(line: Point[], at: Point): [Point[], Point[]] {
  if (line.length < 2) return [line, []];
  const wide = Math.cos((at.lat * Math.PI) / 180); // a degree to the east is shorter than one to the north
  let best = { away: Infinity, i: 0, p: line[0] };
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const [dx, dy] = [(b.lng - a.lng) * wide, b.lat - a.lat];
    const all = dx * dx + dy * dy;
    const t = all ? Math.min(1, Math.max(0, ((at.lng - a.lng) * wide * dx + (at.lat - a.lat) * dy) / all)) : 0;
    const p = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
    const away = ((p.lng - at.lng) * wide) ** 2 + (p.lat - at.lat) ** 2;
    if (away < best.away) best = { away, i, p };
  }
  return [[...line.slice(0, best.i), best.p], [best.p, ...line.slice(best.i)]];
}
