export type Slot = { start: number; end: number };

/** The first moment from `from` on when the machine has `length` free, between or after what is planned already. */
export function firstGap(busy: readonly Slot[], from: number, length: number) {
  let at = from;
  for (const slot of [...busy].sort((a, b) => a.start - b.start)) {
    if (slot.end <= at) continue;
    if (slot.start >= at + length) break;
    at = slot.end;
  }
  return at;
}

export type Machine = { id: string; busy: Slot[] };
/** Plans steps one after the other, each on the machine of its kind that can start first. When two can, the one with less to do gets it. */
export function plan(steps: readonly { kind: string; length: number }[], machines: ReadonlyMap<string, Machine[]>, from: number) {
  let at = from;
  return steps.map(({ kind, length }) => {
    const options = (machines.get(kind) ?? []).map((m) => ({ m, start: firstGap(m.busy, at, length) }));
    if (!options.length) throw new Error(`There is no machine for "${kind}".`);
    const best = options.reduce((a, b) => (b.start < a.start || (b.start === a.start && b.m.busy.length < a.m.busy.length) ? b : a), options[0]);
    const slot = { start: best.start, end: best.start + length };
    best.m.busy.push(slot);
    at = slot.end;
    return { machine: best.m.id, ...slot };
  });
}
export const overlaps = (a: Slot, b: Slot) => a.start < b.end && b.start < a.end;

export type Planned = { id: string; machine: string; job: string; seq: number; start: number; end: number; running: boolean };
/** Work that should have begun but didn't moves along, and pushes what comes after it. Returns only what changed. */
export function roll(all: readonly Planned[], now: number) {
  const machineFree = new Map<string, number>();
  const jobFree = new Map<string, number>();
  const moved: { id: string; start: number; end: number }[] = [];
  const order = [...all].sort((a, b) => Number(b.running) - Number(a.running) || a.start - b.start || a.seq - b.seq);
  for (const p of order) {
    const start = p.running ? p.start : Math.max(p.start, now, machineFree.get(p.machine) ?? 0, jobFree.get(p.job) ?? 0);
    const end = p.running ? Math.max(p.end, now) : start + (p.end - p.start);
    machineFree.set(p.machine, Math.max(end, machineFree.get(p.machine) ?? 0));
    jobFree.set(p.job, Math.max(end, jobFree.get(p.job) ?? 0));
    if (Math.abs(start - p.start) > 60_000 || Math.abs(end - p.end) > 60_000) moved.push({ id: p.id, start, end });
  }
  return moved;
}
