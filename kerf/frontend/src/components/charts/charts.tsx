"use client";

import { cn } from "cn";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, PolarAngleAxis, RadialBar, RadialBarChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { count, plural, share, usd, usdShort } from "@/lib/format";
import { dayShort, dayTitle } from "@/lib/time";
import type { CenterLoad, Cost, OeeDay, Output, Point, StockValue } from "@/lib/types";
import { AXIS, GRID, Legend, NumberTable, STILL, Tip, tip } from "./parts";

const month = (label: string) => new Date(`${label}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric" });
export type Step = "day" | "week" | "month";
/** A long time is counted in weeks or months. The title of a point says which. */
export const pointTitle = (label: string, step: Step) => (step === "month" ? month(label) : step === "week" ? `Week of ${dayShort(label)}` : dayTitle(label));
const pointShort = (label: string, step: Step) => (step === "month" ? month(label).slice(0, 3) : dayShort(label));
export function stepOf(labels: string[]): Step {
  if (labels.length < 2) return "day";
  const days = (Date.parse(labels[labels.length - 1]) - Date.parse(labels[labels.length - 2])) / 86_400_000;
  return days > 20 ? "month" : days > 5 ? "week" : "day";
}

/** One line over time with light under it. */
export function TrendArea({ points, name, format = usd, short = usdShort, className, table = true }: { points: Point[]; name: string; format?: (n: number) => string; short?: (n: number) => string; className?: string; table?: boolean }) {
  const step = stepOf(points.map((p) => p.label));
  const id = `fill-${name.replace(/\W/g, "")}`;
  return (
    <>
      <ChartContainer config={{ value: { label: name, color: "var(--c1)" } } satisfies ChartConfig} className={cn("aspect-auto h-56 w-full", className)} aria-hidden>
        <AreaChart data={points} margin={{ top: 8, right: 6, bottom: 0, left: 0 }}>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--lime)" stopOpacity="0.6" /><stop offset="1" stopColor="var(--lime)" stopOpacity="0.04" /></linearGradient></defs>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} tickFormatter={(l: string) => pointShort(l, step)} minTickGap={30} />
          <YAxis {...AXIS} width={52} tickFormatter={short} tickCount={4} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<Point>((d) => <Tip title={pointTitle(d.label, step)} lines={[{ name, value: format(d.value), color: "var(--c1)" }]} />)} />
          <Area dataKey="value" type="monotone" stroke="var(--color-value)" strokeWidth={2} fill={`url(#${id})`} activeDot={{ r: 4 }} {...STILL} />
        </AreaChart>
      </ChartContainer>
      {table && <NumberTable caption={name} head={["When", name]} rows={points.map((p) => [pointTitle(p.label, step), format(p.value)])} />}
    </>
  );
}

const OEE = { availability: { label: "Availability", color: "var(--c1)" }, performance: { label: "Performance", color: "var(--c2)" }, quality: { label: "Quality", color: "var(--c3)" } } satisfies ChartConfig;
const OEE_KEYS = ["availability", "performance", "quality"] as const;

/** Three rings and the number they make together. */
export function OeeRings({ oee, className }: { oee: OeeDay; className?: string }) {
  const data = [...OEE_KEYS].reverse().map((k) => ({ name: OEE[k].label, value: Math.min(100, oee[k] * 100), fill: OEE[k].color }));
  return (
    <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-3", className)}>
      <div className="relative mx-auto size-40 shrink-0">
        <ChartContainer config={OEE} className="aspect-square size-40" aria-hidden>
          <RadialBarChart data={data} innerRadius="46%" outerRadius="100%" barSize={11} startAngle={90} endAngle={-270}>
            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
            <RadialBar dataKey="value" background={{ fill: "var(--well)" }} cornerRadius={6} {...STILL} />
          </RadialBarChart>
        </ChartContainer>
        <p className="absolute inset-0 grid place-content-center text-center"><span className="numeral text-2xl leading-7">{share(oee.oee)}</span></p>
      </div>
      <dl className="grid min-w-32 flex-1 gap-2 text-sm">
        {OEE_KEYS.map((k) => <div key={k} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[4px]" style={{ background: OEE[k].color }} /><dt className="text-soft">{OEE[k].label}</dt><dd className="figure ml-auto font-medium">{share(oee[k])}</dd></div>)}
      </dl>
    </div>
  );
}

export function OeeLines({ days, className }: { days: OeeDay[]; className?: string }) {
  const rows = days.filter((d) => d.oee > 0);
  const step = stepOf(rows.map((d) => d.day));
  const floor = Math.floor(Math.min(9, ...rows.flatMap((d) => OEE_KEYS.map((k) => d[k] * 10))));
  const ticks = Array.from({ length: 11 - floor }, (_, i) => (floor + i) / 10).filter((_, i, all) => all.length < 7 || (all.length - 1 - i) % 2 === 0);
  return (
    <>
      <Legend items={OEE_KEYS.map((k) => ({ name: OEE[k].label, color: OEE[k].color }))} />
      <ChartContainer config={OEE} className={cn("mt-3 aspect-auto h-60 w-full", className)} aria-hidden>
        <LineChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} tickFormatter={(d: string) => pointShort(d, step)} minTickGap={34} />
          <YAxis {...AXIS} width={42} domain={[floor / 10, 1]} ticks={ticks} tickFormatter={(v: number) => share(v)} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<OeeDay>((d) => <Tip title={pointTitle(d.day, step)} lines={[...OEE_KEYS.map((k) => ({ name: OEE[k].label, value: share(d[k], 1), color: OEE[k].color })), { name: "OEE", value: share(d.oee, 1) }]} />)} />
          {OEE_KEYS.map((k) => <Line key={k} dataKey={k} type="monotone" stroke={OEE[k].color} strokeWidth={2} dot={rows.length < 3} activeDot={{ r: 4 }} {...STILL} />)}
        </LineChart>
      </ChartContainer>
    </>
  );
}

/** Two bars side by side: a plan in charcoal, what happened in lime. */
export function PairBars<T extends object>({ rows, x, xText, names, keys, format = count, className }: { rows: T[]; x: keyof T & string; xText: (v: string) => string; names: [string, string]; keys: [keyof T & string, keyof T & string]; format?: (n: number) => string; className?: string }) {
  const colors = ["var(--ink)", "var(--lime-deep)"];
  const get = (d: T, k: keyof T) => d[k] as unknown;
  return (
    <>
      <Legend items={names.map((name, i) => ({ name, color: colors[i] }))} />
      <ChartContainer config={{}} className={cn("mt-3 aspect-auto h-44 w-full", className)} aria-hidden>
        <BarChart data={rows} barGap={2} barCategoryGap="24%" margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey={(d: T) => String(get(d, x))} {...AXIS} tickFormatter={xText} minTickGap={8} interval="preserveStartEnd" />
          <YAxis {...AXIS} width={format === count ? 26 : 50} tickFormatter={(v: number) => (format === count ? count(v) : usdShort(v))} tickCount={4} allowDecimals={false} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<T>((d) => <Tip title={xText(String(get(d, x)))} lines={keys.map((k, i) => ({ name: names[i], value: format(Number(get(d, k))), color: colors[i] }))} />)} />
          {keys.map((k, i) => <Bar key={k} dataKey={(d: T) => Number(get(d, k))} fill={colors[i]} radius={[4, 4, 0, 0]} maxBarSize={18} {...STILL} />)}
        </BarChart>
      </ChartContainer>
      <NumberTable caption={names.join(" and ")} head={["", ...names]} rows={rows.map((r) => [xText(String(get(r, x))), ...keys.map((k) => format(Number(get(r, k))))])} />
    </>
  );
}

const COSTS = [["material", "Material", "var(--c1)"], ["labor", "Labor", "var(--c2)"], ["machine", "Machines", "var(--c3)"], ["overhead", "Overhead", "var(--c4)"]] as const;
/** What the jobs cost, in four parts. */
export function CostMix({ cost }: { cost: Cost }) {
  const rows = COSTS.map(([key, name, fill]) => ({ name, value: cost[key], fill }));
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="relative mx-auto size-40 shrink-0">
        <ChartContainer config={{}} className="aspect-square size-40" aria-hidden>
          <PieChart>
            <ChartTooltip content={tip<(typeof rows)[number]>((d) => <Tip title={d.name} lines={[{ name: "Cost", value: usd(Math.round(d.value / 100) * 100), color: d.fill }, { name: "Part", value: share(d.value / (cost.total || 1)) }]} />)} />
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="var(--sheet)" strokeWidth={3} cornerRadius={4} {...STILL} />
          </PieChart>
        </ChartContainer>
        <p className="absolute inset-0 grid place-content-center text-center"><span className="numeral text-xl leading-6">{usdShort(cost.total)}</span></p>
      </div>
      <dl className="grid min-w-32 flex-1 gap-2 text-sm">{rows.map((r) => <div key={r.name} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[4px]" style={{ background: r.fill }} /><dt className="text-soft">{r.name}</dt><dd className="figure ml-auto font-medium">{share(r.value / (cost.total || 1))}</dd></div>)}</dl>
    </div>
  );
}

/** Half a circle that fills up. */
export function Gauge({ value, label, className }: { value: number; label: string; className?: string }) {
  const r = 82;
  const all = Math.PI * r;
  return (
    <div className={cn("relative mx-auto w-full max-w-56", className)}>
      <svg viewBox="0 0 200 108" role="img" aria-label={label} className="w-full">
        <path d={`M ${100 - r} 100 A ${r} ${r} 0 0 1 ${100 + r} 100`} fill="none" stroke="var(--well)" strokeWidth="16" strokeLinecap="round" />
        <path d={`M ${100 - r} 100 A ${r} ${r} 0 0 1 ${100 + r} 100`} fill="none" stroke="var(--lime-deep)" strokeWidth="16" strokeLinecap="round" strokeDasharray={`${all * Math.min(1, value)} ${all * 2}`} className="transition-[stroke-dasharray] duration-700" />
      </svg>
      <p aria-hidden className="numeral absolute inset-x-0 bottom-0 text-center text-3xl">{share(value)}</p>
    </div>
  );
}

export function OutputBars({ days }: { days: Output[] }) {
  const step = stepOf(days.map((d) => d.label));
  return (
    <>
      <Legend items={[{ name: "Good parts", color: "var(--c1)" }, { name: "Scrap", color: "var(--bad)" }]} />
      <ChartContainer config={{ good: { label: "Good parts", color: "var(--c1)" }, scrap: { label: "Scrap", color: "var(--bad)" } }} className="mt-3 aspect-auto h-60 w-full" aria-hidden>
        <BarChart data={days} barCategoryGap={days.length > 40 ? 1 : 3} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} tickFormatter={(l: string) => pointShort(l, step)} minTickGap={34} />
          <YAxis {...AXIS} width={44} tickFormatter={count} tickCount={5} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<Output>((d) => <Tip title={pointTitle(d.label, step)} lines={[{ name: "Good parts", value: count(d.good), color: "var(--c1)" }, { name: "Scrap", value: count(d.scrap), color: "var(--bad)" }]} />)} />
          <Bar dataKey="good" stackId="a" fill="var(--color-good)" {...STILL} />
          <Bar dataKey="scrap" stackId="a" fill="var(--color-scrap)" stroke="var(--sheet)" strokeWidth={days.length > 40 ? 0 : 1} radius={[3, 3, 0, 0]} minPointSize={0} {...STILL} />
        </BarChart>
      </ChartContainer>
    </>
  );
}

const LOAD = [["running", "Making parts", "var(--c1)"], ["idle", "Waiting for work", "var(--quiet)"], ["down", "Stopped", "var(--bad)"]] as const;
/** The hours of every machine, all bars as long as the time that passed. */
export function LoadBars({ centers }: { centers: CenterLoad[] }) {
  const sum = (c: CenterLoad) => c.running + c.idle + c.down || 1;
  return (
    <>
      <Legend items={LOAD.map(([, name, color]) => ({ name, color }))} />
      <ul className="mt-4 grid gap-3">
        {centers.map((c) => (
          <li key={c.name} className="grid grid-cols-[minmax(0,9rem)_1fr_3rem] items-center gap-3 text-sm max-sm:grid-cols-[1fr_3rem]">
            <span className="truncate">{c.name}</span>
            <span aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full max-sm:order-3 max-sm:col-span-2" title={LOAD.map(([k, name]) => `${name} ${Math.round(c[k])} h`).join(", ")}>
              {LOAD.map(([k, , color]) => <span key={k} style={{ width: `${(c[k] / sum(c)) * 100}%`, background: color }} />)}
            </span>
            <span className="figure text-right font-medium">{share(c.running / sum(c))}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Names with a bar each, longest first. The value stands at the end, so no axis is needed. */
export function NameBars({ rows, color = "var(--c1)", total }: { rows: { name: string; value: number; text: string; note?: string; color?: string }[]; color?: string; total?: number }) {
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

const STOCK = [["raw", "Raw material", "var(--c1)"], ["part", "Bought parts", "var(--c2)"], ["consumable", "Consumables", "var(--c3)"], ["finished", "Finished goods", "var(--c4)"]] as const;
export function StockAreas({ days }: { days: StockValue[] }) {
  const step = stepOf(days.map((d) => d.label));
  return (
    <>
      <Legend items={STOCK.map(([, name, color]) => ({ name, color }))} />
      <ChartContainer config={{}} className="mt-3 aspect-auto h-60 w-full" aria-hidden>
        <AreaChart data={days} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} tickFormatter={(l: string) => pointShort(l, step)} minTickGap={34} />
          <YAxis {...AXIS} width={52} tickFormatter={usdShort} tickCount={5} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<StockValue>((d) => <Tip title={pointTitle(d.label, step)} lines={STOCK.map(([k, name, color]) => ({ name, value: usdShort(d[k]), color }))} />)} />
          {STOCK.map(([k, , color]) => <Area key={k} dataKey={k} stackId="a" type="monotone" stroke="var(--sheet)" strokeWidth={1.5} fill={color} fillOpacity={0.92} {...STILL} />)}
        </AreaChart>
      </ChartContainer>
    </>
  );
}

/** What lay on the shelf each day, with the line that says when to order again. */
export function ShelfLine({ days, reorderAt, unit }: { days: Point[]; reorderAt: number; unit: string }) {
  const text = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })} ${unit}`;
  return (
    <>
      <Legend items={[{ name: "In stock", color: "var(--c1)" }, { name: `Order again at ${text(reorderAt)}`, color: "var(--warn)" }]} />
      <ChartContainer config={{}} className="mt-3 aspect-auto h-56 w-full" aria-hidden>
        <AreaChart data={days} margin={{ top: 8, right: 6, bottom: 0, left: 0 }}>
          <defs><linearGradient id="shelf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--lime)" stopOpacity="0.5" /><stop offset="1" stopColor="var(--lime)" stopOpacity="0.05" /></linearGradient></defs>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} tickFormatter={dayShort} minTickGap={36} />
          <YAxis {...AXIS} width={48} tickFormatter={(v: number) => v.toLocaleString("en-US", { notation: "compact" })} tickCount={5} domain={[0, "auto"]} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<Point>((d) => <Tip title={dayTitle(d.label)} lines={[{ name: "In stock", value: text(d.value), color: "var(--c1)" }]} />)} />
          <Area dataKey="value" type="stepAfter" stroke="var(--c1)" strokeWidth={2} fill="url(#shelf)" {...STILL} />
          {reorderAt > 0 && <ReferenceLine y={reorderAt} stroke="var(--warn)" strokeWidth={1.5} strokeDasharray="5 4" />}
        </AreaChart>
      </ChartContainer>
      <NumberTable caption="Stock per day" head={["Day", "In stock"]} rows={days.map((d) => [dayTitle(d.label), text(d.value)])} />
    </>
  );
}

/** How many quotes are in each state. */
export function CountBars({ points, colors, name, one }: { points: Point[]; colors?: Record<string, string>; name: (label: string) => string; one: string }) {
  return (
    <ChartContainer config={{}} className="aspect-auto h-56 w-full" aria-hidden>
      <BarChart data={points} barCategoryGap="28%" margin={{ top: 20, right: 0, bottom: 0, left: 0 }}>
        <XAxis dataKey="label" {...AXIS} tickFormatter={name} interval={0} />
        <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<Point>((d) => <Tip title={name(d.label)} lines={[{ name: "Number", value: plural(d.value, one) }]} />)} />
        <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={52} label={{ position: "top", fontSize: 12, fill: "var(--ink)" }} {...STILL}>{points.map((p) => <Cell key={p.label} fill={colors?.[p.label] ?? "var(--c1)"} />)}</Bar>
      </BarChart>
    </ChartContainer>
  );
}
