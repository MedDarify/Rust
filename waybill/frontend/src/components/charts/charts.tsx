"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { count, madShort, share } from "@/lib/format";
import { weekday, weekGrid } from "@/lib/insights";
import { plainDay } from "@/lib/time";
import type { Day, DayOfWork, Tally } from "@/lib/types";
import { AXIS, ChartPanel, GRID, Legend, Tip, tip } from "./parts";

const round = [4, 4, 0, 0] as [number, number, number, number];
const dayName = (d: string) => plainDay(d);
const fullDay = (d: string) => plainDay(d, { weekday: "short", day: "numeric", month: "short" });

/** A line may cross the words of a goal. This keeps them readable. */
const halo = { stroke: "var(--panel)", strokeWidth: 5, paintOrder: "stroke", strokeLinejoin: "round" } as const;

/** Done today by the hour, and what is still expected. */
export function DeliveriesByHour({ hours, className }: { hours: Day[]; className?: string }) {
  const hint = tip<Day>((d) => <Tip title={d.day} lines={[{ name: "Delivered", value: count(d.value), color: "var(--c2)" }, { name: "Expected", value: count(d.other), color: "var(--c1)" }]} />);
  return (
    <ChartPanel title="Deliveries today" note="By the hour" className={className} numbers={{ head: ["Hour", "Delivered", "Expected"], rows: hours.map((h) => [h.day, h.value, h.other]) }}>
      <div className="h-52"><ResponsiveContainer>
        <BarChart data={hours} margin={{ left: -28, right: 0, top: 6, bottom: 0 }} barCategoryGap={2}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} interval={5} tickFormatter={(h: string) => h.slice(0, 5)} />
          <YAxis {...AXIS} allowDecimals={false} width={52} />
          <Tooltip content={hint} cursor={{ fill: "var(--well)" }} />
          <Bar dataKey="value" stackId="a" fill="var(--c2)" stroke="var(--panel)" strokeWidth={1} radius={round} />
          <Bar dataKey="other" stackId="a" fill="var(--c1)" stroke="var(--panel)" strokeWidth={1} radius={round} />
        </BarChart>
      </ResponsiveContainer></div>
      <Legend className="mt-2" items={[{ name: "Delivered", color: "var(--c2)" }, { name: "Expected", color: "var(--c1)" }]} />
    </ChartPanel>
  );
}

/** Share of loads on time, day by day, with the goal. Days without a load leave a gap. */
export function OnTimeLine({ days, goal = 95, title = "On time", note, className }: { days: Day[]; goal?: number; title?: string; note?: React.ReactNode; className?: string }) {
  const data = days.map((d) => ({ ...d, shown: d.other > 0 ? d.value : null }));
  const low = Math.min(goal - 5, ...data.flatMap((d) => (d.shown === null ? [] : [d.shown])));
  const floor = Math.max(0, Math.floor(low / 10) * 10);
  const hint = tip<(typeof data)[number]>((d) => <Tip title={fullDay(d.day)} lines={d.shown === null ? [{ name: "Loads", value: "none" }] : [{ name: "On time", value: `${Math.round(d.value)}%`, color: "var(--c1)" }, { name: "Loads", value: count(d.other) }]} />);
  return (
    <ChartPanel title={title} note={note} className={className} numbers={{ head: ["Day", "On time", "Loads"], rows: days.map((d) => [fullDay(d.day), d.other ? `${Math.round(d.value)}%` : "no loads", d.other]) }}>
      <div className="h-56"><ResponsiveContainer>
        <LineChart data={data} margin={{ left: -8, right: 12, top: 10, bottom: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} minTickGap={48} tickFormatter={dayName} />
          <YAxis {...AXIS} domain={[floor, 100]} width={48} tickFormatter={(v: number) => `${v}%`} />
          <Tooltip content={hint} cursor={{ stroke: "var(--quiet)" }} />
          <ReferenceLine y={goal} stroke="var(--soft)" strokeDasharray="4 4" label={{ value: `Goal ${goal}%`, position: "insideBottomRight", fill: "var(--soft)", fontSize: 11, ...halo }} />
          <Line dataKey="shown" stroke="var(--c1)" strokeWidth={2} connectNulls dot={false} activeDot={{ r: 4, stroke: "var(--sheet)", strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer></div>
    </ChartPanel>
  );
}

/** Bars for each day. The last one, still open, is violet. */
export function DayBars({ days, title, note, unit, money, goal, height = "h-52", className }: { days: Day[]; title: string; note?: React.ReactNode; unit: string; money?: boolean; goal?: { value: number; name: string }; height?: string; className?: string }) {
  const say = (n: number) => (money ? madShort(n) : `${count(n, n % 1 ? 1 : 0)}${unit ? ` ${unit}` : ""}`);
  const hint = tip<Day>((d) => <Tip title={fullDay(d.day)} lines={[{ name: title, value: say(d.value), color: "var(--c2)" }]} />);
  return (
    <ChartPanel title={title} note={note} className={className} numbers={{ head: ["Day", title], rows: days.map((d) => [fullDay(d.day), say(d.value)]) }}>
      <div className={height}><ResponsiveContainer>
        <BarChart data={days} margin={{ left: money ? 0 : -20, right: 4, top: 10, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} minTickGap={30} tickFormatter={dayName} />
          <YAxis {...AXIS} width={52} tickFormatter={(v: number) => v.toLocaleString("en-US", { notation: "compact" })} />
          <Tooltip content={hint} cursor={{ fill: "var(--well)" }} />
          {goal && <ReferenceLine y={goal.value} stroke="var(--soft)" strokeDasharray="4 4" label={{ value: goal.name, position: "insideTopRight", fill: "var(--soft)", fontSize: 11, ...halo }} />}
          <Bar dataKey="value" radius={round} maxBarSize={28}>{days.map((d, i) => <Cell key={d.day} fill={i === days.length - 1 ? "var(--c1)" : "var(--c2)"} />)}</Bar>
        </BarChart>
      </ResponsiveContainer></div>
    </ChartPanel>
  );
}

/** What an agent did alone and what it asked, day by day. */
export function WorkBars({ days, className }: { days: DayOfWork[]; className?: string }) {
  const hint = tip<DayOfWork>((d) => <Tip title={fullDay(d.day)} lines={[{ name: "Alone", value: count(d.auto), color: "var(--c2)" }, { name: "You approved", value: count(d.approved), color: "var(--c1)" }, { name: "You dismissed", value: count(d.dismissed), color: "var(--c3)" }]} />);
  return (
    <ChartPanel title="Work of the last days" className={className} numbers={{ head: ["Day", "Alone", "Approved", "Dismissed"], rows: days.map((d) => [fullDay(d.day), d.auto, d.approved, d.dismissed]) }}>
      <div className="h-48"><ResponsiveContainer>
        <BarChart data={days} margin={{ left: -20, right: 4, top: 8, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} minTickGap={36} tickFormatter={dayName} />
          <YAxis {...AXIS} allowDecimals={false} width={52} />
          <Tooltip content={hint} cursor={{ fill: "var(--well)" }} />
          <Bar dataKey="auto" stackId="a" fill="var(--c2)" stroke="var(--panel)" maxBarSize={26} />
          <Bar dataKey="approved" stackId="a" fill="var(--c1)" stroke="var(--panel)" maxBarSize={26} />
          <Bar dataKey="dismissed" stackId="a" fill="var(--c3)" stroke="var(--panel)" maxBarSize={26} radius={round} />
        </BarChart>
      </ResponsiveContainer></div>
      <Legend className="mt-2" items={[{ name: "Alone", color: "var(--c2)" }, { name: "You approved", color: "var(--c1)" }, { name: "You dismissed", color: "var(--c3)" }]} />
    </ChartPanel>
  );
}

/** Lying bars with their names, longest first. */
export function RankBars({ items, title, note, say = count, className }: { items: Tally[]; title: string; note?: React.ReactNode; say?: (n: number) => string; className?: string }) {
  const most = Math.max(1, ...items.map((i) => i.count));
  const all = items.reduce((n, i) => n + i.count, 0) || 1;
  return (
    <ChartPanel title={title} note={note} className={className} numbers={{ head: ["Name", "Number", "Share"], rows: items.map((i) => [i.key, say(i.count), share(i.count / all)]) }}>
      <ul className="grid gap-3">
        {items.map((i) => (
          <li key={i.key} className="text-[0.8125rem]">
            <div className="flex justify-between gap-3"><span className="truncate">{i.key}</span><span className="figure shrink-0 text-soft"><span className="font-medium text-ink">{say(i.count)}</span> {share(i.count / all)}</span></div>
            <span aria-hidden className="mt-1.5 block h-1.5 rounded-full bg-well"><span className="block h-full rounded-full bg-[var(--c1)]" style={{ width: `${(i.count / most) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
    </ChartPanel>
  );
}

/** What the loads of a day brought in: their costs and what is left over. */
export function MoneyBars({ days, className }: { days: Day[]; className?: string }) {
  const data = days.map((d) => ({ day: d.day, cost: Math.min(d.other, d.value), left: Math.max(0, d.value - d.other), all: d.value }));
  const all = days.reduce((n, d) => ({ rate: n.rate + d.value, cost: n.cost + d.other }), { rate: 0, cost: 0 });
  const hint = tip<(typeof data)[number]>((d) => <Tip title={fullDay(d.day)} lines={[{ name: "Earned", value: madShort(d.all) }, { name: "Left over", value: madShort(d.left), color: "var(--c1)" }, { name: "Costs", value: madShort(d.cost), color: "var(--c2)" }]} />);
  return (
    <ChartPanel title="Money by day" note={all.rate ? `${madShort(all.rate - all.cost)} left over after fuel, tolls, wear and wages` : undefined} className={className} numbers={{ head: ["Day", "Earned", "Costs", "Left over"], rows: days.map((d) => [fullDay(d.day), madShort(d.value), madShort(d.other), madShort(d.value - d.other)]) }}>
      <div className="h-56"><ResponsiveContainer>
        <BarChart data={data} margin={{ left: -8, right: 4, top: 10, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} minTickGap={36} tickFormatter={dayName} />
          <YAxis {...AXIS} width={52} tickFormatter={(v: number) => v.toLocaleString("en-US", { notation: "compact" })} />
          <Tooltip content={hint} cursor={{ fill: "var(--well)" }} />
          <Bar dataKey="cost" stackId="a" fill="var(--c2)" stroke="var(--panel)" maxBarSize={28} />
          <Bar dataKey="left" stackId="a" fill="var(--c1)" stroke="var(--panel)" maxBarSize={28} radius={round} />
        </BarChart>
      </ResponsiveContainer></div>
      <Legend className="mt-2" items={[{ name: "Costs", color: "var(--c2)" }, { name: "Left over", color: "var(--c1)" }]} />
    </ChartPanel>
  );
}

/** Deliveries by weekday and hour. The more, the darker. */
export function WeekHeat({ hours, className }: { hours: Tally[]; className?: string }) {
  const grid = weekGrid(hours);
  const top = Math.max(1, ...grid.flat());
  const [at, setAt] = useState<{ d: number; h: number } | null>(null);
  const shade = (n: number) => (n ? `color-mix(in oklab, var(--c1) ${Math.round(12 + (n / top) * 88)}%, var(--sheet))` : "var(--well)");
  return (
    <ChartPanel title="When loads arrive" note="By weekday and hour" className={className} numbers={{ head: ["Day", ...Array.from({ length: 24 }, (_, h) => `${h}:00`)], rows: grid.map((row, d) => [weekday(d + 1), ...row]) }}>
      <div onPointerLeave={() => setAt(null)} aria-hidden>
        {grid.map((row, d) => (
          <div key={d} className="flex items-center">
            <span className="w-9 shrink-0 text-xs text-soft">{weekday(d + 1).slice(0, 3)}</span>
            {row.map((n, h) => <span key={h} onPointerEnter={() => setAt({ d, h })} className="h-8 min-w-0 flex-1 p-px"><span className={`block h-full rounded-[4px] ${at?.d === d && at.h === h ? "ring-2 ring-ink" : ""}`} style={{ background: shade(n) }} /></span>)}
          </div>
        ))}
        <div className="mt-1.5 flex pl-9 text-xs text-soft">{[0, 6, 12, 18].map((h) => <span key={h} className="figure flex-1">{h}:00</span>)}</div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-soft">
        <span className="figure">{at ? <><span className="font-medium text-ink">{count(grid[at.d][at.h])}</span> {grid[at.d][at.h] === 1 ? "delivery" : "deliveries"}, {weekday(at.d + 1)} {at.h}:00 to {at.h + 1}:00</> : "Point at an hour to see its number"}</span>
        <span className="flex shrink-0 items-center gap-1.5">0<span aria-hidden className="h-2 w-20 rounded-full" style={{ background: `linear-gradient(90deg, ${shade(0.01)}, ${shade(top)})` }} /><span className="figure">{top}</span></span>
      </div>
    </ChartPanel>
  );
}
