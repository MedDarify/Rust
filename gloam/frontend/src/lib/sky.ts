import type { SkyChoice } from "@/gen/views";

/** Four colours make a sky: up, middle, the glow, and down. */
export type Sky = [string, string, string, string];
type Hours = [hour: number, light: Sky, dark: Sky][];

const HOURS: Hours = [
  [1, ["#c6cdee", "#d8d3f1", "#b3a0e6", "#e8e2f6"], ["#0a0c1b", "#111129", "#33296e", "#0a0a13"]],
  [6.5, ["#dbe4fb", "#ffe5d6", "#ffb792", "#ffd8e3"], ["#12121f", "#261a24", "#7d432b", "#1a1325"]],
  [12.5, ["#bcdcfb", "#e0eefc", "#ffeccf", "#ecebff"], ["#0c1420", "#122033", "#35506e", "#0f141f"]],
  [19, ["#cfd8ff", "#ffdac6", "#ff9c69", "#f5b4d4"], ["#110f20", "#281626", "#8f4423", "#1b1030"]],
];
/** The hour each choice stands for. "CLOCK" is the real one. */
const FIXED: Record<Exclude<SkyChoice, "CLOCK">, number> = { DAWN: 6.5, DAY: 12.5, DUSK: 19, NIGHT: 1 };
export const hourOfSky = (choice: SkyChoice, hour: number) => (choice === "CLOCK" ? hour : FIXED[choice]);

export function mix(a: string, b: string, t: number) {
  const at = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) * (1 - t) + at(b, i) * t).toString(16).padStart(2, "0")).join("")}`;
}
/** The colours at any hour, 14.5 is half past two. They flow from one time of day into the next, also over midnight. */
export function skyAt(hour: number, dark: boolean): Sky {
  const h = ((hour % 24) + 24) % 24;
  const i = HOURS.findLastIndex(([at]) => at <= h);
  const from = HOURS[i < 0 ? HOURS.length - 1 : i];
  const to = HOURS[(i + 1) % HOURS.length];
  const length = (to[0] - from[0] + 24) % 24;
  const t = ((h - from[0] + 24) % 24) / length;
  const soft = t * t * (3 - 2 * t);
  const side = dark ? 2 : 1;
  return from[side].map((c, k) => mix(c, to[side][k], soft)) as Sky;
}
/** The same sky without a shader, for the first moment and for old devices. */
export const skyCss = ([up, middle, glow, down]: Sky) => `radial-gradient(60% 55% at 78% 68%, ${glow}, transparent 70%), radial-gradient(70% 60% at 12% 92%, ${down}, transparent 72%), linear-gradient(170deg, ${up}, ${middle} 62%, ${down})`;
