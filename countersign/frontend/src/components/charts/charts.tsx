"use client";

import { cn } from "cn";
import Link from "next/link";
import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, LineChart, Pie, PieChart, ReferenceArea, ReferenceDot, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { dayFromNow, hourAgo, num, usd, usdRound, usdShort } from "@/lib/format";
import { AGENTS, AGENT_KINDS } from "@/lib/names";
import type { AgentKind, Home, Report } from "@/lib/types";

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
          {l.color && <span className="h-0.5 w-3 rounded-full" style={{ background: l.color }} />}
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

export function Legend({ items }: { items: { name: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-1.5">
          <span className="w-4 border-t-2" style={{ borderColor: i.color, borderStyle: i.dashed ? "dashed" : "solid" }} />
          {i.name}
        </li>
      ))}
    </ul>
  );
}

/** Sales for 28 days. The last 7 stand out. */
export function RevenueBars({ daily, className }: { daily: number[]; className?: string }) {
  const data = daily.map((cents, i) => ({ day: dayFromNow(i - daily.length + 1), cents, now: i >= daily.length - 7 }));
  return (
    <>
      <ChartContainer config={{}} className={cn("aspect-auto h-44 w-full", className)} aria-hidden>
        <BarChart data={data} barCategoryGap={2} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} interval={6} />
          <YAxis {...AXIS} width={40} tickFormatter={usdShort} tickCount={4} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<(typeof data)[0]>((d) => <Tip title={d.day} lines={[{ name: "Sales", value: usd(d.cents) }]} />)} />
          <Bar dataKey="cents" radius={[4, 4, 0, 0]} {...STILL}>{data.map((d) => <Cell key={d.day} fill={d.now ? "var(--stock)" : "var(--quiet)"} />)}</Bar>
        </BarChart>
      </ChartContainer>
      <Table caption="Sales per day" head={["Day", "Sales"]} rows={data.map((d) => [d.day, usd(d.cents)])} />
    </>
  );
}

/** Sales by hour, the last 24 hours against the 24 before. */
export function HourLines({ hours }: { hours: Home["hours"] }) {
  const upTo = (i: number, of: (h: Home["hours"][number]) => number) => hours.slice(0, i + 1).reduce((s, h) => s + of(h), 0);
  const data = hours.map((h, i) => ({ hour: hourAgo(h.ago), cents: h.cents, before: h.before_cents, sum: upTo(i, (x) => x.cents), sumBefore: upTo(i, (x) => x.before_cents) }));
  return (
    <>
      <Legend items={[{ name: "Last 24 hours", color: "var(--stock)" }, { name: "The day before", color: "var(--soft)", dashed: true }]} />
      <ChartContainer config={{}} className="mt-3 aspect-auto h-48 w-full" aria-hidden>
        <LineChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="hour" {...AXIS} interval={5} />
          <YAxis {...AXIS} width={40} tickFormatter={usdShort} tickCount={4} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<(typeof data)[0]>((d) => <Tip title={`By ${d.hour}`} lines={[{ name: "Last 24 hours", value: usdRound(d.sum), color: "var(--stock)" }, { name: "The day before", value: usdRound(d.sumBefore), color: "var(--soft)" }]} />)} />
          <Line dataKey="sumBefore" stroke="var(--soft)" strokeWidth={2} strokeDasharray="4 4" dot={false} {...STILL} />
          <Line dataKey="sum" stroke="var(--stock)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} {...STILL} />
        </LineChart>
      </ChartContainer>
      <Table caption="Sales added up by hour" head={["Hour", "Last 24 hours", "The day before"]} rows={data.map((d) => [d.hour, usdRound(d.sum), usdRound(d.sumBefore)])} />
    </>
  );
}

const MID = 160;
const RING = (i: number) => 132 - i * 18;
const spot = (deg: number, r: number): [number, number] => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [MID + r * Math.cos(rad), MID + r * Math.sin(rad)];
};
const arc = (from: number, to: number, r: number) => {
  const [x1, y1] = spot(from, r);
  const [x2, y2] = spot(to, r);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/** The last 24 hours on a clock face. One ring for an agent, one arc for an hour, thicker when it did more. */
export function AgentClock({ work }: { work: Home["work"] }) {
  const [now] = useState(() => new Date());
  const [over, setOver] = useState<Home["work"][number] | null>(null);
  const [only, setOnly] = useState<AgentKind | null>(null);
  const hand = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 360;
  const max = Math.max(1, ...work.map((w) => w.n));
  const total = (kind: AgentKind) => work.filter((w) => w.agent === kind).reduce((s, w) => s + w.n, 0);
  const asked = work.reduce((s, w) => s + w.asked, 0);
  const [hx, hy] = spot(hand, 146);
  const [ix, iy] = spot(hand, 44);
  return (
    <div>
      <div className="relative mx-auto max-w-[22rem]">
        <svg viewBox="0 0 320 320" className="w-full" aria-hidden onPointerLeave={() => setOver(null)}>
          <circle cx={MID} cy={MID} r={141} fill="var(--muted)" />
          <path d={`M${MID} ${MID}L${spot(0, 141).join(" ")}A141 141 0 ${hand > 180 ? 1 : 0} 1 ${spot(hand, 141).join(" ")}Z`} fill="var(--brand)" fillOpacity={0.07} />
          {AGENT_KINDS.map((k, i) => <circle key={k} cx={MID} cy={MID} r={RING(i)} fill="none" stroke="var(--line)" />)}
          {Array.from({ length: 24 }, (_, i) => {
            const [x1, y1] = spot(i * 15, 145);
            const [x2, y2] = spot(i * 15, i % 6 ? 148 : 152);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--soft)" strokeOpacity={i % 6 ? 0.4 : 0.9} />;
          })}
          {work.map((w) => {
            const r = RING(AGENT_KINDS.indexOf(w.agent));
            const end = hand - w.ago * 15;
            const today = end > 0;
            const dim = only && only !== w.agent;
            const [ax, ay] = spot(end - 7.5, r);
            return (
              <g key={`${w.agent}${w.ago}`} onPointerEnter={() => setOver(w)} opacity={dim ? 0.12 : today || over === w ? 1 : 0.38} className="transition-opacity duration-150">
                <path d={arc(end - 13, end - 2, r)} fill="none" stroke={AGENTS[w.agent].color} strokeWidth={over === w ? 11 : 4 + (w.n / max) * 5} strokeLinecap="round" />
                <path d={arc(end - 15, end, r)} fill="none" stroke="transparent" strokeWidth={17} />
                {w.asked > 0 && <circle cx={ax} cy={ay} r={4.5} fill="var(--warn)" stroke="var(--sheet)" strokeWidth={2} />}
              </g>
            );
          })}
          <line x1={ix} y1={iy} x2={hx} y2={hy} stroke="var(--ink)" strokeWidth={1.75} />
          <circle cx={hx} cy={hy} r={4} fill="var(--ink)" />
          <circle cx={MID} cy={MID} r={44} fill="var(--sheet)" stroke="var(--line)" />
          {over ? (
            <text x={MID} y={MID} textAnchor="middle" fill="var(--ink)">
              <tspan x={MID} dy={-8} fontSize={12} fontWeight={600}>{AGENTS[over.agent].name}</tspan>
              <tspan x={MID} dy={16} fontSize={12} fill="var(--soft)">{hourAgo(over.ago)}</tspan>
              <tspan x={MID} dy={16} fontSize={12}>{over.n} {over.n === 1 ? "task" : "tasks"}</tspan>
            </text>
          ) : (
            <text x={MID} y={MID} textAnchor="middle" fill="var(--ink)">
              <tspan x={MID} dy={4} fontSize={21} letterSpacing={-0.6} className="font-num">{now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/ [AP]M/, "")}</tspan>
              <tspan x={MID} dy={16} fontSize={11} fill="var(--soft)">{now.getHours() < 12 ? "AM" : "PM"}, now</tspan>
            </text>
          )}
        </svg>
        {[["12 AM", "top-0 left-1/2 -translate-x-1/2 -translate-y-1/2"], ["6 AM", "top-1/2 left-full -translate-x-1/3 -translate-y-1/2"], ["12 PM", "top-full left-1/2 -translate-x-1/2 -translate-y-1/2"], ["6 PM", "top-1/2 right-full translate-x-1/3 -translate-y-1/2"]].map(([t, at]) => <span key={t} aria-hidden className={cn("absolute text-[0.6875rem] whitespace-nowrap text-soft", at)}>{t}</span>)}
      </div>
      <ul className="mt-6 flex flex-wrap gap-1.5 text-sm" onPointerLeave={() => setOnly(null)}>
        {AGENT_KINDS.map((k) => (
          <li key={k}>
            <Link href={`/app/agents/${k}`} onPointerEnter={() => setOnly(k)} onFocus={() => setOnly(k)} onBlur={() => setOnly(null)} className="flex h-7 items-center gap-1.5 rounded-full px-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
              <span className="size-2 rounded-full" style={{ background: AGENTS[k].color }} />{AGENTS[k].name}<span className="figure text-soft">{num(total(k))}</span>
            </Link>
          </li>
        ))}
        <li className="flex h-7 items-center gap-1.5 px-2"><span className="size-2 rounded-full bg-warn" />Asked you<span className="figure text-soft">{num(asked)}</span></li>
      </ul>
      <Table caption="Tasks of each agent in the last 24 hours" head={["Agent", "Hour", "Tasks", "Put to you"]} rows={work.map((w) => [AGENTS[w.agent].name, hourAgo(w.ago), w.n, w.asked])} />
    </div>
  );
}

const SLICES = ["var(--stock)", "var(--pricing)", "var(--care)", "var(--risk)", "var(--catalog)"];

/** Parts of a whole, at most five and a rest, each named with its share beside the ring. */
export function Donut({ items, center }: { items: { name: string; value: number; note?: string }[]; center: string }) {
  const sum = items.reduce((s, i) => s + i.value, 0);
  const rest = items.slice(5);
  const data = [...items.slice(0, 5), ...(rest.length ? [{ name: "Other", value: rest.reduce((s, i) => s + i.value, 0), note: undefined }] : [])].map((i, n) => ({ ...i, fill: SLICES[n] ?? "var(--quiet)" }));
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
      <div className="relative mx-auto size-32 shrink-0" aria-hidden>
        <ChartContainer config={{}} className="aspect-square size-32">
          <PieChart>
            <ChartTooltip content={tip<(typeof data)[0]>((d) => <Tip title={d.name} lines={[{ name: "Requests", value: num(d.value) }, ...(d.note ? [{ name: "Worth", value: d.note }] : [])]} />)} />
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="var(--sheet)" strokeWidth={2} {...STILL} />
          </PieChart>
        </ChartContainer>
        <span className="pointer-events-none absolute inset-0 grid place-content-center text-center"><span className="numeral text-2xl leading-6">{num(sum)}</span><span className="text-xs text-soft">{center}</span></span>
      </div>
      <ul className="grid min-w-40 flex-1 gap-1.5 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: d.fill }} />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <span className="figure font-medium">{Math.round((d.value / Math.max(1, sum)) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Bars from the left, each with its name and value written out. */
export function NamedBars({ items, className }: { items: { name: string; value: number; label: string; note?: React.ReactNode; color?: string }[]; className?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className={cn("grid gap-3", className)}>
      {items.map((i) => (
        <li key={i.name}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{i.name}</span>
            <span className="flex shrink-0 items-baseline gap-2">{i.note && <span className="text-xs text-soft">{i.note}</span>}<span className="figure font-medium">{i.label}</span></span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-secondary"><div className="h-full rounded-full" style={{ width: `${Math.max(1.5, (i.value / max) * 100)}%`, background: i.color ?? "var(--stock)" }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function Spark({ values, className, color = "var(--stock)" }: { values: number[]; className?: string; color?: string }) {
  const max = Math.max(1, ...values);
  return (
    <span aria-hidden className={cn("flex h-8 items-end gap-0.5", className)}>
      {values.map((v, i) => <span key={i} className="w-1.5 rounded-t-[3px]" style={{ height: `${Math.max(6, (v / max) * 100)}%`, background: i >= values.length - 7 ? color : "var(--quiet)" }} />)}
    </span>
  );
}

/** Units on the shelf for the next days: with the reorder and without it. */
export function ShelfChart({ without, withPlan, lands, height = "h-56" }: { without: number[]; withPlan?: number[]; lands?: { day: number; qty: number }; height?: string }) {
  const data = without.map((w, i) => ({ i, day: i === 0 ? "Today" : dayFromNow(i), without: w, plan: withPlan?.[i] }));
  const empty = (withPlan ?? without).length ? without.findIndex((w) => w <= 0) : -1;
  return (
    <>
      <Legend items={withPlan ? [{ name: "If you sign", color: "var(--stock)" }, { name: "If you don't", color: "var(--soft)", dashed: true }] : [{ name: "Units on the shelf", color: "var(--stock)" }]} />
      <ChartContainer config={{}} className={cn("mt-3 aspect-auto w-full", height)} aria-hidden>
        <ComposedChart data={data} margin={{ top: 18, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          {empty > 0 && <ReferenceArea x1={empty} x2={withPlan && lands && lands.day > empty ? lands.day : data.length - 1} fill="var(--bad)" fillOpacity={0.09} label={{ value: "Sold out", position: "insideTop", fill: "var(--bad-ink)", fontSize: 12 }} />}
          <XAxis dataKey="i" type="number" domain={[0, data.length - 1]} ticks={[0, 7, 14, 21, 28]} tickFormatter={(i) => data[i]?.day ?? ""} {...AXIS} />
          <YAxis {...AXIS} width={40} tickFormatter={num} tickCount={4} padding={{ top: 14 }} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<(typeof data)[0]>((d) => <Tip title={d.day} lines={withPlan ? [{ name: "If you sign", value: num(d.plan ?? 0), color: "var(--stock)" }, { name: "If you don't", value: num(d.without), color: "var(--soft)" }] : [{ name: "Units", value: num(d.without) }]} />)} />
          <Line dataKey="without" stroke={withPlan ? "var(--soft)" : "var(--stock)"} strokeWidth={2} strokeDasharray={withPlan ? "4 4" : undefined} dot={false} {...STILL} />
          {withPlan && <Line dataKey="plan" stroke="var(--stock)" strokeWidth={2} dot={false} {...STILL} />}
          {withPlan && lands && lands.day < data.length && <ReferenceDot x={lands.day} y={withPlan[lands.day]} r={5} fill="var(--stock)" stroke="var(--sheet)" strokeWidth={2} label={{ value: `${num(lands.qty)} arrive`, position: "top", fill: "var(--ink)", fontSize: 12 }} />}
        </ComposedChart>
      </ChartContainer>
      <Table caption="Units on the shelf" head={withPlan ? ["Day", "If you sign", "If you don't"] : ["Day", "Units"]} rows={data.map((d) => (withPlan ? [d.day, d.plan ?? 0, d.without] : [d.day, d.without]))} />
    </>
  );
}

/** One channel or product over time, against the time before when there is one. */
export function TrendArea({ now, before, format = usdRound, names = ["Last 30 days", "The 30 days before"], label }: { now: number[]; before?: number[]; format?: (n: number) => string; names?: [string, string]; label: string }) {
  const data = now.map((v, i) => ({ day: dayFromNow(i - now.length + 1), now: v, before: before?.[i] }));
  const money = format === usdRound;
  return (
    <>
      {before && <Legend items={[{ name: names[0], color: "var(--stock)" }, { name: names[1], color: "var(--soft)", dashed: true }]} />}
      <ChartContainer config={{}} className="mt-3 aspect-auto h-52 w-full" aria-hidden>
        <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} interval={now.length > 35 ? 13 : 6} />
          <YAxis {...AXIS} width={40} tickFormatter={money ? usdShort : num} tickCount={4} allowDecimals={false} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<(typeof data)[0]>((d) => <Tip title={d.day} lines={[{ name: before ? names[0] : label, value: format(d.now), color: "var(--stock)" }, ...(before ? [{ name: names[1], value: format(d.before ?? 0), color: "var(--soft)" }] : [])]} />)} />
          {before && <Area dataKey="before" stroke="var(--soft)" strokeWidth={2} strokeDasharray="4 4" fill="none" {...STILL} />}
          <Area dataKey="now" stroke="var(--stock)" strokeWidth={2} fill="var(--stock)" fillOpacity={0.12} {...STILL} />
        </AreaChart>
      </ChartContainer>
      <Table caption={label} head={["Day", names[0], ...(before ? [names[1]] : [])]} rows={data.map((d) => [d.day, format(d.now), ...(before ? [format(d.before ?? 0)] : [])])} />
    </>
  );
}

/** From last week's sales to this week's, one step for each channel. */
export function Bridge({ report }: { report: Report }) {
  const change = (c: Report["channels"][number]) => c.now_cents - c.before_cents;
  const steps = report.channels.map((c, i) => {
    const d = change(c);
    const from = report.before_cents + report.channels.slice(0, i).reduce((s, x) => s + change(x), 0);
    const at = from + d;
    return { name: c.name, range: [Math.min(from, at), Math.max(from, at)] as [number, number], d, fill: d >= 0 ? "var(--stock)" : "var(--risk)", label: `${d >= 0 ? "+" : "-"}${usdShort(Math.abs(d))}` };
  });
  const data = [
    { name: "Week before", range: [0, report.before_cents] as [number, number], d: report.before_cents, fill: "var(--quiet)", label: usdShort(report.before_cents) },
    ...steps,
    { name: "This week", range: [0, report.now_cents] as [number, number], d: report.now_cents, fill: "var(--ink)", label: usdShort(report.now_cents) },
  ];
  return (
    <>
      <div className="overflow-x-auto">
        <ChartContainer config={{}} className="aspect-auto h-64 w-full min-w-136" aria-hidden>
          <BarChart data={data} margin={{ top: 22, right: 0, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid {...GRID} />
            <XAxis dataKey="name" {...AXIS} interval={0} />
            <YAxis {...AXIS} width={44} tickFormatter={usdShort} tickCount={4} />
            <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<(typeof data)[0]>((d) => <Tip title={d.name} lines={[{ name: d.name.includes("eek") ? "Sales" : "Change", value: `${d.d < 0 ? "-" : ""}${usdRound(Math.abs(d.d))}` }]} />)} />
            <Bar dataKey="range" radius={4} minPointSize={2} {...STILL}>
              {data.map((d) => <Cell key={d.name} fill={d.fill} />)}
              <LabelList dataKey="label" position="top" fill="var(--ink)" fontSize={12} fontWeight={600} />
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
      <Table caption="What moved sales" head={["Step", "Amount"]} rows={data.map((d) => [d.name, usdRound(d.d)])} />
    </>
  );
}

/** Margin against how much of the stock sold. Corners say what to do. */
export function MarginMap({ products }: { products: Report["products"] }) {
  const mids = { margin: 65, sold: 50 };
  // Names only at the far ends, where dots don't crowd each other.
  const by = [...products].sort((a, b) => a.sell_through - b.sell_through);
  const named = new Set([...by.slice(0, 2), ...by.slice(-2)].map((p) => p.id));
  const data = products.map((p) => ({ ...p, tag: named.has(p.id) ? p.name : "" }));
  const lowest = Math.max(0, Math.floor((Math.min(60, ...products.map((p) => p.margin)) - 5) / 10) * 10);
  const highest = Math.min(100, Math.ceil((Math.max(70, ...products.map((p) => p.margin)) + 3) / 10) * 10);
  return (
    <>
      <ChartContainer config={{}} className="aspect-auto h-80 w-full" aria-hidden>
        <ScatterChart margin={{ top: 8, right: 16, bottom: 18, left: 0 }}>
          <CartesianGrid stroke="var(--line)" />
          <XAxis type="number" dataKey="sell_through" domain={[0, 100]} {...AXIS} unit="%" label={{ value: "Share of stock sold in 30 days", position: "insideBottom", offset: -12, fill: "var(--soft)", fontSize: 12 }} />
          <YAxis type="number" dataKey="margin" domain={[lowest, highest]} ticks={Array.from({ length: (highest - lowest) / 10 + 1 }, (_, i) => lowest + i * 10)} {...AXIS} unit="%" width={44} />
          <ZAxis type="number" dataKey="revenue_cents" range={[60, 460]} />
          <ReferenceLine x={mids.sold} stroke="var(--input)" />
          <ReferenceLine y={mids.margin} stroke="var(--input)" />
          <ChartTooltip cursor={false} content={tip<(typeof data)[0]>((d) => <Tip title={d.name} lines={[{ name: "Margin", value: `${d.margin}%` }, { name: "Sold", value: `${d.sell_through}%` }, { name: "Sales, 30 days", value: usdRound(d.revenue_cents) }]} />)} />
          <Scatter data={data} fill="var(--stock)" fillOpacity={0.7} stroke="var(--sheet)" strokeWidth={2} {...STILL}>
            <LabelList dataKey="tag" content={({ x, y, width, value }) => (value ? <text x={Number(x) + Number(width) / 2} y={Number(y) - 7} textAnchor="middle" fill="var(--ink)" fontSize={12}>{value}</text> : null)} />
          </Scatter>
        </ScatterChart>
      </ChartContainer>
      <Table caption="Margin and share sold" head={["Product", "Margin", "Sold", "Sales"]} rows={products.map((p) => [p.name, `${p.margin}%`, `${p.sell_through}%`, usdRound(p.revenue_cents)])} />
    </>
  );
}
