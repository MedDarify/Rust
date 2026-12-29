"use client";

import { cn } from "cn";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceArea, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { count, usd, usdShort } from "@/lib/format";
import { dayShort, dayTitle, hourText, shortDate } from "@/lib/time";
import type { Reports, Vital } from "@/lib/types";

const GRID = { stroke: "var(--line)", vertical: false } as const;
const AXIS = { tickLine: false, axisLine: false, tick: { fill: "var(--soft)", fontSize: 12 } } as const;
const STILL = { isAnimationActive: false } as const;

/** The small box that follows the pointer. */
function Tip({ title, lines }: { title: string; lines: { name: string; value: string; color?: string }[] }) {
  return (
    <div className="min-w-32 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium">{title}</p>
      {lines.map((l) => (
        <p key={l.name} className="flex items-center gap-1.5">
          {l.color && <span className="size-2 rounded-full" style={{ background: l.color }} />}
          <span className="text-soft">{l.name}</span>
          <span className="figure ml-auto pl-3 text-[0.8125rem] font-medium">{l.value}</span>
        </p>
      ))}
    </div>
  );
}
type TipProps<T> = { active?: boolean; payload?: readonly { payload?: T }[] };
const tip = <T,>(render: (d: T) => React.ReactNode) =>
  function ChartTip({ active, payload }: TipProps<T>) {
    const d = payload?.[0]?.payload;
    return active && d ? render(d) : null;
  };

/** The same numbers as a table, for screen readers. */
function Table({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">{items.map((i) => <li key={i.name} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[4px]" style={{ background: i.color }} />{i.name}</li>)}</ul>;
}

/** Money that came in, day by day. */
export function CollectedArea({ days, className }: { days: Reports["collected"]; className?: string }) {
  return (
    <>
      <ChartContainer config={{}} className={cn("aspect-auto h-56 w-full", className)} aria-hidden>
        <AreaChart data={days} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
          <defs><linearGradient id="money" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--glow-a)" stopOpacity="0.55" /><stop offset="1" stopColor="var(--glow-a)" stopOpacity="0" /></linearGradient></defs>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} tickFormatter={dayShort} minTickGap={36} />
          <YAxis {...AXIS} width={48} tickFormatter={usdShort} tickCount={4} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<Reports["collected"][number]>((d) => <Tip title={dayTitle(d.day)} lines={[{ name: "Collected", value: usd(d.cents), color: "var(--glow-b)" }]} />)} />
          <Area dataKey="cents" type="monotone" stroke="var(--glow-b)" strokeWidth={2} fill="url(#money)" activeDot={{ r: 4 }} {...STILL} />
        </AreaChart>
      </ChartContainer>
      <Table caption="Collected per day" head={["Day", "Collected"]} rows={days.map((d) => [d.day, usd(d.cents)])} />
    </>
  );
}

const VISIT_COLORS = [{ name: "Done", key: "done", color: "var(--glow-b)" }, { name: "Cancelled", key: "cancelled", color: "var(--quiet)" }, { name: "No-show", key: "missed", color: "var(--warn)" }] as const;
export function VisitBars({ days }: { days: Reports["visits"] }) {
  return (
    <>
      <Legend items={[...VISIT_COLORS]} />
      <ChartContainer config={{}} className="mt-3 aspect-auto h-52 w-full" aria-hidden>
        <BarChart data={days} barCategoryGap={days.length > 40 ? 1 : 3} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} tickFormatter={dayShort} minTickGap={36} />
          <YAxis {...AXIS} width={34} tickCount={4} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<Reports["visits"][number]>((d) => <Tip title={dayTitle(d.day)} lines={VISIT_COLORS.map((c) => ({ name: c.name, value: count(d[c.key]), color: c.color }))} />)} />
          {VISIT_COLORS.map((c, i) => <Bar key={c.key} dataKey={c.key} stackId="a" fill={c.color} stroke="var(--sheet)" strokeWidth={days.length > 40 ? 0 : 1} radius={i === 2 ? [4, 4, 0, 0] : 0} {...STILL} />)}
        </BarChart>
      </ChartContainer>
      <Table caption="Visits per day" head={["Day", "Done", "Cancelled", "No-show"]} rows={days.map((d) => [d.day, d.done, d.cancelled, d.missed])} />
    </>
  );
}

/** Waiting time by hour. The longest hour is green, the rest is quiet. */
export function WaitBars({ hours }: { hours: { hour: number; min: number }[] }) {
  const most = Math.max(...hours.map((h) => h.min));
  return (
    <>
      <ChartContainer config={{}} className="aspect-auto h-36 w-full" aria-hidden>
        <BarChart data={hours} barCategoryGap="16%" margin={{ top: 18, right: 0, bottom: 0, left: 0 }}>
          <defs><linearGradient id="wait" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--glow-a)" /><stop offset="1" stopColor="var(--glow-b)" /></linearGradient></defs>
          <XAxis dataKey="hour" {...AXIS} tickFormatter={(h: number) => hourText(h).replace(" ", "").toLowerCase().replace("m", "")} interval={0} />
          <ChartTooltip cursor={false} content={tip<(typeof hours)[number]>((d) => <Tip title={`From ${hourText(d.hour)}`} lines={[{ name: "Average wait", value: `${d.min} min` }]} />)} />
          <Bar dataKey="min" radius={8} label={{ position: "top", fontSize: 11, fill: "var(--soft)" }} {...STILL}>{hours.map((h) => <Cell key={h.hour} fill={h.min === most ? "url(#wait)" : "var(--quiet)"} />)}</Bar>
        </BarChart>
      </ChartContainer>
      <Table caption="Average wait by hour" head={["Hour", "Minutes"]} rows={hours.map((h) => [hourText(h.hour), h.min])} />
    </>
  );
}

/** Names with a bar each, longest first. The value stands at the end, so no axis is needed. */
export function NameBars({ rows, color = "var(--glow-b)", total }: { rows: { name: string; value: number; text: string; note?: string; color?: string }[]; color?: string; total?: number }) {
  const most = total ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="grid gap-3.5">
      {rows.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="mb-1.5 flex items-baseline justify-between gap-3"><span className="min-w-0 truncate">{r.name}{r.note && <span className="ml-2 text-xs text-soft">{r.note}</span>}</span><span className="figure shrink-0 font-medium">{r.text}</span></div>
          <div aria-hidden className="h-2 rounded-full bg-well"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (r.value / most) * 100)}%`, background: r.color ?? color }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Blood pressure at the last visits, with the usual range behind it. */
export function PressureLines({ vitals }: { vitals: Vital[] }) {
  const data = vitals.map((v) => ({ ...v, at: shortDate(v.takenAt) }));
  return (
    <>
      <Legend items={[{ name: "Upper", color: "var(--glow-b)" }, { name: "Lower", color: "var(--ink)" }]} />
      <ChartContainer config={{}} className="mt-3 aspect-auto h-52 w-full" aria-hidden>
        <LineChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <ReferenceArea y1={90} y2={130} fill="var(--glow-a)" fillOpacity={0.12} />
          <ReferenceArea y1={60} y2={85} fill="var(--quiet)" fillOpacity={0.18} />
          <XAxis dataKey="id" {...AXIS} tickFormatter={(id: string) => data.find((d) => d.id === id)?.at ?? ""} minTickGap={24} />
          <YAxis {...AXIS} width={34} domain={[40, "dataMax + 10"]} tickCount={5} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<(typeof data)[number]>((d) => <Tip title={d.at} lines={[{ name: "Upper", value: String(d.systolic), color: "var(--glow-b)" }, { name: "Lower", value: String(d.diastolic), color: "var(--ink)" }, { name: "Pulse", value: String(d.pulse) }]} />)} />
          <Line dataKey="systolic" stroke="var(--glow-b)" strokeWidth={2} dot={{ r: 4, fill: "var(--glow-b)", stroke: "var(--sheet)", strokeWidth: 2 }} {...STILL} />
          <Line dataKey="diastolic" stroke="var(--ink)" strokeWidth={2} dot={{ r: 4, fill: "var(--ink)", stroke: "var(--sheet)", strokeWidth: 2 }} {...STILL} />
          <ReferenceLine y={130} stroke="var(--warn)" strokeDasharray="4 4" />
        </LineChart>
      </ChartContainer>
      <Table caption="Blood pressure" head={["Day", "Upper", "Lower", "Pulse", "Oxygen"]} rows={data.map((d) => [d.at, d.systolic, d.diastolic, d.pulse, `${d.oxygen}%`])} />
    </>
  );
}
