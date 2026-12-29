/** What an agent wants to do on the front page. */
export type Wish = { id: string; agent: string; title: string; note: string; km?: number; money?: number; cold?: boolean; writes?: boolean; hour?: number; never?: string };
export type Rules = { km: number; money: number; cold: boolean; quiet: boolean };

const QUIET = { from: 21, until: 6 };

/** The same rules, in the same order, as `backend/internal/core/autonomy`. Null means the agent may do it alone. */
export function asksBecause(w: Wish, r: Rules): string | null {
  if (w.never) return w.never;
  if (w.km !== undefined && w.km > r.km) return "It is outside the limit you set for this task.";
  if (w.money !== undefined && w.money > r.money) return "It costs more than agents may spend alone.";
  if (r.cold && w.cold) return "Cold loads always need a person.";
  if (r.quiet && w.writes && w.hour !== undefined && (w.hour >= QUIET.from || w.hour < QUIET.until)) return "Customers get no messages from agents at night.";
  return null;
}
