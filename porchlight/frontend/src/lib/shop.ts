import type { Hours } from "@/gen/views";
import { WEEK, WEEKDAYS } from "./names";
import { minuteText } from "./time";

/** "Mon to Fri 8 AM to 5 PM, Sat 9 AM to 1 PM". Days with the same hours stand together. */
export function hoursText(hours: Hours) {
  const short = (d: number) => WEEKDAYS[d].slice(0, 3);
  const groups: { days: number[]; text: string }[] = [];
  for (const d of WEEK) {
    const h = hours[d];
    if (!h) continue;
    const text = h.from === 0 && h.to >= 1440 ? "all day" : `${minuteText(h.from)} to ${minuteText(h.to)}`;
    const last = groups.at(-1);
    if (last?.text === text && WEEK.indexOf(d) === WEEK.indexOf(last.days.at(-1) ?? d) + 1) last.days.push(d);
    else groups.push({ days: [d], text });
  }
  return groups.map((g) => `${g.days.length > 1 ? `${short(g.days[0])} to ${short(g.days.at(-1) ?? g.days[0])}` : short(g.days[0])} ${g.text}`).join(", ") || "Always closed";
}
