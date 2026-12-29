"use client";

import { Fragment, useState } from "react";

import { WEEKDAYS } from "@/constant/labels";
import type { ActivityStats } from "@/types/analytics";
import { plural } from "@/utils/format";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** Darker means busier. One hue, from the card's own color up to the first chart color. */
export function HourHeatmap({ cells }: { cells: ActivityStats["by_hour"] }) {
  const counts = new Map(cells.map((cell) => [`${cell.weekday}-${cell.hour}`, cell.count]));
  const max = Math.max(1, ...cells.map((cell) => cell.count));
  const [active, setActive] = useState<{ day: number; hour: number } | null>(null);
  const shade = (count: number) =>
    count === 0
      ? "var(--muted)"
      : `color-mix(in oklab, var(--chart-1) ${Math.round(18 + (count / max) * 82)}%, var(--card))`;

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[560px] grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] gap-1 text-xs text-muted-foreground">
          {WEEKDAYS.map((name, index) => (
            <Fragment key={name}>
              <span className="self-center">{name}</span>
              {HOURS.map((hour) => {
                const count = counts.get(`${index + 1}-${hour}`) ?? 0;
                return (
                  <span
                    key={hour}
                    title={`${name} ${clock(hour)}: ${plural(count, "action")}`}
                    onPointerEnter={() => setActive({ day: index, hour })}
                    onPointerLeave={() => setActive(null)}
                    className="h-8 rounded-md hover:outline-2 hover:outline-foreground"
                    style={{ background: shade(count) }}
                  />
                );
              })}
            </Fragment>
          ))}
          <span />
          {HOURS.map((hour) => (
            <span key={hour} className="pt-1 tabular-nums">
              {hour % 3 === 0 ? String(hour).padStart(2, "0") : ""}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span aria-live="off">
          {active
            ? `${WEEKDAYS[active.day]} at ${clock(active.hour)}: ${plural(counts.get(`${active.day + 1}-${active.hour}`) ?? 0, "action")}`
            : "Point at an hour to see its number."}
        </span>
        <span className="flex items-center gap-1.5">
          0
          {[0, 0.25, 0.5, 0.75, 1].map((step) => (
            <span key={step} aria-hidden className="size-3.5 rounded-[3px]" style={{ background: shade(step * max) }} />
          ))}
          {max}
        </span>
      </div>
    </div>
  );
}
