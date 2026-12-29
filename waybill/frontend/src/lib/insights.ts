import { count, plural } from "./format";
import type { Analytics } from "./types";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekday = (n: number) => DAYS[n - 1] ?? "";

/** The hours of a week from keys like "4-14": Thursday, 14:00. */
export function weekGrid(hours: Analytics["hours"]) {
  const grid = DAYS.map(() => Array.from({ length: 24 }, () => 0));
  for (const h of hours) {
    const [d, at] = h.key.split("-").map(Number);
    if (grid[d - 1]?.[at] !== undefined) grid[d - 1][at] += h.count;
  }
  return grid;
}

/** What stands out in the numbers, in plain sentences. It only says what the numbers can carry. */
export function insights(a: Analytics): { text: string; tone: "good" | "bad" | "plain" }[] {
  const out: ReturnType<typeof insights> = [];
  const moved = Math.round((a.onTimeAll - a.onTimeBefore) * 1000) / 10;
  if (a.loadsAll >= 20 && a.loadsBefore >= 20 && Math.abs(moved) >= 0.5) out.push({ text: `${moved > 0 ? "More" : "Fewer"} loads are on time than in the ${a.days} days before: ${moved > 0 ? "up" : "down"} ${Math.abs(moved)} points.`, tone: moved > 0 ? "good" : "bad" });
  const weak = a.lanes.filter((l) => l.count >= 10).sort((x, y) => x.onTime - y.onTime)[0];
  if (weak && weak.onTime < a.onTimeAll - 0.01) out.push({ text: `${weak.from} to ${weak.to} is the weakest of the big lanes: ${Math.round(weak.count * (1 - weak.onTime))} of ${count(weak.count)} loads came late.`, tone: "bad" });
  const late = a.lateWhy.reduce((n, t) => n + t.count, 0);
  if (late >= 5) out.push({ text: `${a.lateWhy[0].key} is behind ${a.lateWhy[0].count} of ${plural(late, "late load")}.`, tone: "plain" });
  const grid = weekGrid(a.hours);
  const top = Math.max(...grid.flat());
  if (top >= 5) {
    const d = grid.findIndex((row) => row.includes(top));
    out.push({ text: `The busiest hour at the docks is ${weekday(d + 1)} from ${grid[d].indexOf(top)}:00, with ${plural(top, "delivery", "deliveries")}.`, tone: "plain" });
  }
  const empty = Math.round((a.empty - a.emptyBefore) * 1000) / 10;
  if (a.loadsBefore >= 20 && Math.abs(empty) >= 0.3) out.push({ text: `Trucks drove ${empty > 0 ? "more" : "less"} without a load: ${(a.empty * 100).toFixed(1)}% of all kilometres, ${(a.emptyBefore * 100).toFixed(1)}% before.`, tone: empty > 0 ? "bad" : "good" });
  return out.slice(0, 4);
}
