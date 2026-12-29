import type { Hours, VisitView } from "@/gen/views";

/** Visits at the same time stand next to each other. Gives every visit its lane and how many lanes there are. */
export function lanes(visits: VisitView[]) {
  const out = new Map<string, { lane: number; of: number }>();
  let group: VisitView[] = [];
  let ends: number[] = [];
  const close = () => {
    for (const v of group) out.set(v.id, { lane: out.get(v.id)?.lane ?? 0, of: ends.length });
    group = [];
    ends = [];
  };
  for (const v of [...visits].sort((a, b) => a.minute - b.minute)) {
    if (group.length && ends.every((e) => e <= v.minute)) close();
    const free = ends.findIndex((e) => e <= v.minute);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = v.minute + v.minutes;
    group.push(v);
    out.set(v.id, { lane, of: 1 });
  }
  close();
  return out;
}
/** The hours that are shown: an hour before the first door opens, an hour after the last one closes, and every visit. */
export function range(hours: Hours, visits: VisitView[]) {
  const from = [...hours.flatMap((h) => (h ? [h.from - 60] : [])), ...visits.map((v) => v.minute)];
  const to = [...hours.flatMap((h) => (h ? [h.to + 60] : [])), ...visits.map((v) => v.minute + v.minutes)];
  const start = Math.max(0, Math.floor(Math.min(480, ...from) / 60));
  return { start, end: Math.min(24, Math.max(start + 8, Math.ceil(Math.max(1080, ...to) / 60))) };
}
