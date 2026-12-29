"use client";

import Link from "next/link";
import { cn } from "cn";
import { PersonMark } from "@/components/shared/bits";
import { useNow } from "@/lib/hooks";
import { clock, HOUR, hourOf } from "@/lib/time";
import type { Block, CrewRow } from "@/lib/types";

const LOOK = {
  done: "bg-well text-soft",
  plan: "bg-[#d9d0fb] text-[#2f1690] dark:bg-[#40346f] dark:text-[#e0d8ff]",
  now: "bg-brand text-white",
  late: "bg-[#c93a26] text-white",
};
const lookOf = (b: Block) => (b.state === "DELIVERED" ? "done" : b.state === "MOVING" || b.state === "LOADING" ? (b.risk === "LATE" ? "late" : "now") : "plan");

export type Ghost = { driverId: string; shipment: string; start: string; end: string };

/** Who drives what, hour by hour. `ghosts` are loads an agent would give to somebody. */
export function Timeline({ crew, from, hours, every = 2, ghosts = [], picked, className }: { crew: CrewRow[]; from: number; hours: number; every?: number; ghosts?: Ghost[]; picked?: string; className?: string }) {
  const now = useNow() || from;
  const to = from + hours * HOUR;
  const place = (t: number) => ((t - from) / (to - from)) * 100;
  const ticks = Array.from({ length: Math.floor(hours / every) + 1 }, (_, i) => from + i * every * HOUR);
  const bar = (start: string, end: string) => {
    const a = Math.max(0, place(Date.parse(start)));
    const b = Math.min(100, place(Date.parse(end)));
    return b > 0 && a < 100 ? { left: `${a}%`, width: `${Math.max(1.2, b - a)}%` } : null;
  };
  const inside = now > from && now < to;
  return (
    <div className={cn("quiet-scroll overflow-x-auto", className)}>
      <div className="relative min-w-[38rem]">
        <div aria-hidden className="relative ml-36 h-7 text-xs text-soft">
          {ticks.map((t) => <span key={t} style={{ left: `${place(t)}%` }} className={cn("figure absolute -translate-x-1/2", ((inside && Math.abs(place(t) - place(now)) < 6) || place(t) > 98) && "opacity-0")}>{clock(t)}</span>)}
          {inside && <span style={{ left: `${place(now)}%` }} className="figure absolute -top-0.5 -translate-x-1/2 rounded-full bg-brand px-2 py-0.5 font-medium text-white">{clock(now)}</span>}
        </div>
        <ul className="relative">
          {crew.map((c) => (
            <li key={c.driverId} className="flex h-12 items-center border-t border-line/70 first:border-0">
              <Link href={`/app/drivers/${c.driverId}`} className="ring-focus flex w-36 shrink-0 items-center gap-2 rounded-lg pr-2">
                <PersonMark name={c.driver} className="size-7 text-[0.625rem]" />
                <span className="min-w-0 leading-tight"><span className="block truncate text-[0.8125rem] font-medium">{c.driver}</span><span className="block truncate text-xs text-soft">{c.vehicle || "No truck"}</span></span>
              </Link>
              <div className="relative h-7 flex-1">
                {ticks.map((t) => <span key={t} aria-hidden style={{ left: `${place(t)}%` }} className="absolute -inset-y-2.5 w-px bg-line" />)}
                {c.blocks.map((b) => {
                  const style = bar(b.start, b.end);
                  const name = `${b.shipment}, ${b.from} to ${b.to}, ${clock(b.start)} to ${clock(b.end)}`;
                  return style && <Link key={b.shipment} href={`/app/shipments/${b.shipment}`} title={name} aria-label={`${b.shipment.replace("WB-", "")} ${b.to}, loaded in ${b.from}, ${clock(b.start)} to ${clock(b.end)}`} style={style} className={cn("ring-focus figure absolute inset-y-0 flex items-center overflow-hidden rounded-lg px-2 text-xs whitespace-nowrap ring-1 ring-sheet", LOOK[lookOf(b)], picked === b.shipment && "outline-2 outline-ink")}>{b.shipment.replace("WB-", "")}{" "}<span className="ml-1.5 truncate opacity-85">{b.to}</span></Link>;
                })}
                {ghosts.filter((g) => g.driverId === c.driverId).map((g) => {
                  const style = bar(g.start, g.end);
                  return style && <span key={g.shipment} title={`The Dispatch Agent would give ${g.shipment} to ${c.driver}`} style={style} className="figure hatch absolute inset-y-0 flex items-center overflow-hidden rounded-lg border-[1.5px] border-dashed border-[var(--c1)] px-2 text-xs whitespace-nowrap text-brand-ink">{g.shipment.replace("WB-", "")}</span>;
                })}
              </div>
            </li>
          ))}
        </ul>
        {inside && <div aria-hidden className="pointer-events-none absolute top-5 right-0 bottom-0 left-36"><span style={{ left: `${place(now)}%` }} className="absolute inset-y-0 w-px bg-brand" /></div>}
      </div>
    </div>
  );
}
export const TIMELINE_KEY: [string, string][] = [["bg-brand", "On the road"], ["bg-[#c93a26]", "Late"], ["bg-[#d9d0fb] dark:bg-[#40346f]", "Planned"], ["bg-quiet", "Delivered"], ["border border-dashed border-[var(--c1)]", "An agent’s idea"]];
export const TimelineKey = ({ className }: { className?: string }) => <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft", className)}>{TIMELINE_KEY.map(([look, name]) => <li key={name} className="flex items-center gap-1.5"><span aria-hidden className={cn("h-2.5 w-4 rounded-[4px]", look)} />{name}</li>)}</ul>;

/** The start of a view that has this moment a third from the left, on a full hour. */
export const viewFrom = (at: number, hours: number) => {
  const hour = Math.floor(at / HOUR) * HOUR - Math.round(hours / 3) * HOUR;
  return hour - (hourOf(hour) % 2) * HOUR;
};
/** Midnight on the company's clock. */
export const dayStart = (at: number) => at - (at % HOUR) - hourOf(at) * HOUR;
