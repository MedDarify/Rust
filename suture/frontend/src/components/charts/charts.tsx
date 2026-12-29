"use client";

import { cn } from "cn";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ReferenceLine, Sankey, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { count, plural, share, usd, usdShort } from "@/lib/format";
import { DENIALS, KINDS, PAYERS, payerName, SOURCES } from "@/lib/names";
import { dayShort, dayTitle, monthName, WEEKDAYS } from "@/lib/time";
import type { Aging, Chart, Clinic, CohortCell, Flow, HeatCell, LoadDay, RevenueMonth, Slice, Step } from "@/lib/types";
import { AXIS, GRID, Legend, NumberTable, STILL, Tip, tip } from "./parts";

/** How a number of the server reads, by its unit. */
export const unitText = (unit: string) => (v: number) => (unit === "usd" ? usdShort(v) : unit === "percent" ? `${v}%` : unit === "minutes" ? `${Math.round(v)} min` : unit === "days" ? `${v} days` : count(Math.round(v)));

/** Names with a bar each. The value stands at the end, so no axis is needed. */
export function NameBars({ rows, color = "var(--c1)", total }: { rows: { name: string; value: number; text: string; note?: string; color?: string; strong?: boolean }[]; color?: string; total?: number }) {
  const most = total ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="grid gap-3.5">
      {rows.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="mb-1.5 flex items-baseline justify-between gap-3"><span className={cn("min-w-0 truncate", r.strong && "font-medium")}>{r.name}{r.note && <span className="ml-2 text-xs font-normal text-soft">{r.note}</span>}</span><span className="figure shrink-0 font-medium">{r.text}</span></div>
          <div aria-hidden className="h-2 rounded-sm bg-well"><div className="h-full rounded-sm transition-[width] duration-700" style={{ width: `${Math.min(100, (r.value / most) * 100)}%`, background: r.color ?? color }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** From one month to the next: every step starts where the last one ended. */
export function Waterfall({ steps, className }: { steps: Step[]; className?: string }) {
  type Bar = { label: string; cents: number; total: boolean; span: [number, number] };
  const bars = steps.reduce<{ at: number; list: Bar[] }>(({ at, list }, s) => {
    const total = s.kind === "TOTAL";
    const end = total ? s.cents : at + s.cents;
    return { at: end, list: [...list, { label: s.label, cents: s.cents, total, span: total ? [0, end] : [Math.min(at, end), Math.max(at, end)] }] };
  }, { at: 0, list: [] }).list;
  const tops = bars.flatMap((b) => b.span).filter((v) => v > 0);
  const low = Math.min(...tops);
  const high = Math.max(...tops);
  // The bars of the months would hide the steps, so the axis starts near the lowest one and the chart says so.
  const every = [500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000, 50_000_000].find((s) => (high - low) * 2 <= s * 4) ?? 100_000_000;
  const floor = Math.max(0, Math.floor((low - (high - low) * 0.8) / every) * every);
  const ticks = Array.from({ length: Math.ceil((high - floor) / every) + 1 }, (_, i) => floor + i * every);
  const text = (b: Bar) => (b.total ? usdShort(b.cents) : `${b.cents < 0 ? "−" : "+"}${usdShort(Math.abs(b.cents))}`);
  const color = (b: Bar) => (b.total ? "var(--ink)" : b.cents < 0 ? "var(--bad)" : "var(--c1)");
  return (
    <>
      <ChartContainer config={{}} className={cn("aspect-auto h-64 w-full", className)} aria-hidden>
        <BarChart data={bars} barCategoryGap="22%" margin={{ top: 22, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} interval={0} height={44} tick={<WrapTick />} />
          <YAxis {...AXIS} width={56} domain={[floor, ticks[ticks.length - 1]]} ticks={ticks} tickFormatter={usdShort} allowDataOverflow />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<Bar>((b) => <Tip title={b.label} lines={[{ name: b.total ? "Collected" : "Changed by", value: b.total ? usd(b.cents) : text(b), color: color(b) }]} />)} />
          <Bar dataKey="span" radius={3} maxBarSize={72} label={({ x, y, width, index }: { x?: number | string; y?: number | string; width?: number | string; index?: number }) => <text x={Number(x) + Number(width) / 2} y={Number(y) - 7} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--ink)">{text(bars[index ?? 0])}</text>} {...STILL}>
            {bars.map((b) => <Cell key={b.label} fill={color(b)} />)}
          </Bar>
        </BarChart>
      </ChartContainer>
      {floor > 0 && <p className="mt-1 text-xs text-soft">The axis starts at {usdShort(floor)}, so the steps can be seen.</p>}
      <NumberTable caption="What changed" head={["Step", "Amount"]} rows={bars.map((b) => [b.label, text(b)])} />
    </>
  );
}
/** Two short lines instead of a cut-off name. */
function WrapTick({ x, y, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  const words = (payload?.value ?? "").split(" ");
  const cut = words.length > 1 ? Math.ceil(words.length / 2) : 1;
  return <text x={x} y={Number(y) + 6} textAnchor="middle" fontSize={11.5} fill="var(--soft)">{[words.slice(0, cut), words.slice(cut)].map((l, i) => <tspan key={i} x={x} dy={i ? 13 : 6}>{l.join(" ")}</tspan>)}</text>;
}

/** One dot for each claim, so a jump can be counted. `since` marks the weeks after something changed. */
export function DotColumns({ slices, since, name = "Refused claims" }: { slices: Slice[]; since?: string; name?: string }) {
  const most = Math.max(1, ...slices.map((s) => s.value));
  // Above 42 a dot stands for more than one, or the column would not fit.
  const wide = most > 26 ? 3 : 2;
  const each = Math.ceil(most / 42);
  return (
    <figure>
      <div aria-hidden className="flex items-end gap-px sm:gap-2">
        {slices.map((s, i) => {
          const late = since ? s.key >= since : false;
          return (
            <div key={s.key} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5" title={`Week of ${s.label || dayShort(s.key)}: ${plural(s.value, "claim")}`}>
              <span className="figure text-xs font-medium">{s.value}</span>
              <span className="grid w-fit gap-0.5 sm:gap-[3px] [direction:rtl] [transform:rotate(180deg)]" style={{ gridTemplateColumns: `repeat(${wide}, auto)` }}>{Array.from({ length: Math.round(s.value / each) }, (_, i) => <span key={i} className={cn("size-1.5 rounded-full sm:size-2", late || !since ? "bg-bad" : "bg-quiet")} />)}</span>
              <span className={cn("w-full border-t pt-1.5 text-center text-[0.6875rem] whitespace-nowrap text-soft", i % 2 && "max-sm:text-transparent")}>{s.label || dayShort(s.key)}</span>
            </div>
          );
        })}
      </div>
      {each > 1 && <figcaption className="mt-2 text-xs text-soft">One dot is {each} claims.</figcaption>}
      <NumberTable caption={`${name} per week`} head={["Week of", name]} rows={slices.map((s) => [s.label || dayShort(s.key), s.value])} />
    </figure>
  );
}

const money = (rows: RevenueMonth[]) => {
  const months = [...new Set(rows.map((r) => r.month))].sort((a, b) => a.localeCompare(b));
  return months.map((month) => ({ month, ...Object.fromEntries(rows.filter((r) => r.month === month).map((r) => [r.payer, r.paid])) }) as { month: string } & Record<string, number | string>);
};
/** A year of money, in bands by payer. */
export function RevenueBands({ rows, className }: { rows: RevenueMonth[]; className?: string }) {
  const data = money(rows);
  const keys = Object.keys(PAYERS).filter((p) => rows.some((r) => r.payer === p));
  return (
    <>
      <Legend items={keys.map((k) => ({ name: PAYERS[k].name, color: PAYERS[k].color }))} />
      <ChartContainer config={{}} className={cn("mt-3 aspect-auto h-72 w-full", className)} aria-hidden>
        <BarChart data={data} barCategoryGap="20%" margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="month" {...AXIS} tickFormatter={(m: string) => monthName(m, false)} />
          <YAxis {...AXIS} width={52} tickFormatter={usdShort} tickCount={5} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<(typeof data)[number]>((d) => <Tip title={monthName(d.month)} lines={[...keys.map((k) => ({ name: PAYERS[k].name, value: usdShort(Number(d[k] ?? 0)), color: PAYERS[k].color })), { name: "Together", value: usdShort(keys.reduce((n, k) => n + Number(d[k] ?? 0), 0)) }]} />)} />
          {keys.map((k, i) => <Bar key={k} dataKey={k} stackId="a" fill={PAYERS[k].color} stroke="var(--sheet)" strokeWidth={1.5} radius={i === keys.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={44} {...STILL} />)}
        </BarChart>
      </ChartContainer>
      <NumberTable caption="Money per month and payer" head={["Month", ...keys.map((k) => PAYERS[k].name)]} rows={data.map((d) => [monthName(d.month), ...keys.map((k) => usd(Number(d[k] ?? 0)))])} />
    </>
  );
}

/** One line over time with a light fill under it. */
export function Trend({ rows, name, format = count, className, domain }: { rows: { key: string; value: number }[]; name: string; format?: (n: number) => string; className?: string; domain?: [number, number | "auto"] }) {
  return (
    <>
      <ChartContainer config={{}} className={cn("aspect-auto h-56 w-full", className)} aria-hidden>
        <AreaChart data={rows} margin={{ top: 8, right: 6, bottom: 0, left: 0 }}>
          <defs><linearGradient id="trend" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c1)" stopOpacity="0.28" /><stop offset="1" stopColor="var(--c1)" stopOpacity="0.02" /></linearGradient></defs>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="key" {...AXIS} tickFormatter={(m: string) => monthName(m, false)} minTickGap={16} />
          <YAxis {...AXIS} width={48} tickFormatter={format} tickCount={4} domain={domain} />
          <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<(typeof rows)[number]>((d) => <Tip title={monthName(d.key)} lines={[{ name, value: format(d.value), color: "var(--c1)" }]} />)} />
          <Area dataKey="value" type="monotone" stroke="var(--c1)" strokeWidth={2} fill="url(#trend)" activeDot={{ r: 4 }} {...STILL} />
        </AreaChart>
      </ChartContainer>
      <NumberTable caption={name} head={["Month", name]} rows={rows.map((r) => [monthName(r.key), format(r.value)])} />
    </>
  );
}

const AGES = [["fresh", "Up to 30 days", "var(--c1)"], ["month", "31 to 60 days", "var(--c3)"], ["older", "Older", "var(--c5)"]] as const;
/** Open money by payer and by how long it has been waiting. */
export function AgingBars({ rows }: { rows: Aging[] }) {
  const sum = (a: Aging) => a.fresh + a.month + a.older;
  const most = Math.max(1, ...rows.map(sum));
  return (
    <>
      <Legend items={AGES.map(([, name, color]) => ({ name, color }))} />
      <ul className="mt-4 grid gap-3.5">
        {rows.map((r) => (
          <li key={r.payer} className="text-sm">
            <div className="mb-1.5 flex justify-between gap-3"><span>{payerName(r.payer)}<span className="ml-2 text-xs text-soft">pays after {Math.round(r.days)} days</span></span><span className="figure font-medium">{usdShort(sum(r))}</span></div>
            <div aria-hidden className="flex h-3 gap-0.5" style={{ width: `${(sum(r) / most) * 100}%` }}>{AGES.map(([k, name, color]) => r[k] > 0 && <span key={k} title={`${name}: ${usd(r[k])}`} className="h-full rounded-[2px]" style={{ width: `${(r[k] / sum(r)) * 100}%`, background: color }} />)}</div>
          </li>
        ))}
      </ul>
      <NumberTable caption="Open money by age" head={["Payer", ...AGES.map((a) => a[1])]} rows={rows.map((r) => [payerName(r.payer), ...AGES.map(([k]) => usd(r[k]))])} />
    </>
  );
}

/** How much of a month was paid one, two, three … weeks after the visit. */
export function CohortTable({ cells }: { cells: CohortCell[] }) {
  const months = [...new Set(cells.map((c) => c.month))].sort((a, b) => a.localeCompare(b));
  const after = [...new Set(cells.map((c) => c.after))].sort((a, b) => a - b).slice(0, 8);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-md border-separate border-spacing-0.5 text-sm">
        <caption className="sr-only">Part of the money of a month that was paid, by weeks after the visit</caption>
        <thead className="text-xs text-soft"><tr><th scope="col" className="pr-3 pb-1 text-left font-medium">Visits of</th>{after.map((a) => <th key={a} scope="col" className="pb-1 text-center font-medium">{a === 1 ? "1 week" : a}</th>)}</tr></thead>
        <tbody>
          {months.map((m) => (
            <tr key={m}>
              <th scope="row" className="pr-3 text-left font-normal whitespace-nowrap">{monthName(m)}</th>
              {after.map((a) => {
                const c = cells.find((x) => x.month === m && x.after === a);
                return <td key={a} className="figure h-9 rounded-[4px] text-center text-xs" style={c && { background: `color-mix(in oklab, var(--c1) ${Math.round(c.share * 96 + 4)}%, var(--sheet))`, color: c.share > 0.92 ? "#fff" : "var(--ink)" }}>{c ? share(c.share) : ""}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Wait by weekday and hour. Darker is longer. */
export function HeatGrid({ cells }: { cells: HeatCell[] }) {
  const hours = [...new Set(cells.map((c) => c.hour))].sort((a, b) => a - b);
  const days = [...new Set(cells.map((c) => c.weekday))].sort((a, b) => a - b);
  const waits = cells.map((c) => c.wait);
  const low = Math.min(...waits);
  const span = Math.max(1, Math.max(...waits) - low);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] border-separate border-spacing-0.5 text-xs">
        <caption className="sr-only">Average wait in minutes by weekday and hour</caption>
        <thead className="text-soft"><tr><td />{hours.map((h) => <th key={h} scope="col" className="pb-1 font-normal">{((h + 11) % 12) + 1} {h < 12 ? "AM" : "PM"}</th>)}</tr></thead>
        <tbody>
          {days.map((d) => (
            <tr key={d}>
              <th scope="row" className="pr-3 text-left text-sm font-normal">{WEEKDAYS[d % 7]}</th>
              {hours.map((h) => {
                const c = cells.find((x) => x.weekday === d && x.hour === h);
                const heat = c ? (c.wait - low) / span : 0;
                return <td key={h} title={c && `${Math.round(c.wait)} min, ${plural(c.visits, "visit")}`} className="figure h-9 rounded-[4px] text-center" style={c && { background: `color-mix(in oklab, var(--c3) ${Math.round(heat * 85 + 5)}%, var(--sheet))` }}>{c ? Math.round(c.wait) : ""}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type FlowNode = { name: string; color: string };
/** Every booking of a time, from how it was made to what followed. */
export function FlowChart({ flow, className }: { flow: Flow; className?: string }) {
  const nodes: FlowNode[] = [];
  const links: { source: number; target: number; value: number }[] = [];
  const node = (name: string, color: string) => nodes.push({ name, color }) - 1;
  const join = (source: number, target: number, value: number) => value > 0 && links.push({ source, target, value });
  const gone = flow.booked - flow.arrived;
  const from = flow.sources.map((s) => node(SOURCES[s.key] ?? s.key, "var(--c2)"));
  const came = node("Came", "var(--c1)");
  const lost = node("Didn’t come", "var(--c5)");
  flow.sources.forEach((s, i) => {
    const part = (s.value * flow.arrived) / (flow.booked || 1);
    join(from[i], came, part);
    join(from[i], lost, s.value - part);
  });
  const seen = flow.kinds.reduce((n, k) => n + k.value, 0) || 1;
  const kinds = flow.kinds.map((k) => node(KINDS[k.key]?.name ?? k.key, KINDS[k.key]?.color ?? "var(--soft)"));
  flow.kinds.forEach((k, i) => join(came, kinds[i], (k.value * flow.seen) / seen));
  if (flow.leftEarly) join(came, node("Left early", "var(--c5)"), flow.leftEarly);
  join(lost, node("Cancelled", "var(--quiet)"), Math.min(gone, flow.cancelled));
  join(lost, node("No-show", "var(--c5)"), Math.min(gone, flow.noShow));
  const next = node("Next visit booked", "var(--c1)");
  const none = node("No next visit yet", "var(--quiet)");
  flow.kinds.forEach((k, i) => {
    const all = (k.value * flow.seen) / seen;
    const part = Math.min(all, (all * flow.followUp) / (flow.seen || 1));
    join(kinds[i], next, part);
    join(kinds[i], none, all - part);
  });
  return (
    <>
      <div className="overflow-x-auto">
        <ChartContainer config={{}} className={cn("aspect-auto h-96 w-full min-w-[44rem]", className)} aria-hidden>
          <Sankey data={{ nodes, links }} nodeWidth={8} nodePadding={18} linkCurvature={0.45} iterations={64} margin={{ top: 8, right: 140, bottom: 8, left: 4 }} node={FlowBox as never} link={{ stroke: "var(--c1)", strokeOpacity: 0.16 }}>
            <ChartTooltip content={({ active, payload }) => {
              const d = (payload?.[0]?.payload as { payload?: { name?: string; value?: number; source?: FlowNode; target?: FlowNode } } | undefined)?.payload;
              return active && d ? <Tip title={d.name ?? `${d.source?.name}, ${d.target?.name}`} lines={[{ name: "Bookings", value: count(Math.round(d.value ?? 0)) }]} /> : null;
            }} />
          </Sankey>
        </ChartContainer>
      </div>
      <NumberTable caption="Bookings from the call to the next visit" head={["Step", "Bookings"]} rows={[...flow.sources.map((s) => [SOURCES[s.key] ?? s.key, s.value]), ["Came", flow.arrived], ["Cancelled", flow.cancelled], ["No-show", flow.noShow], ["Seen", flow.seen], ["Next visit booked", flow.followUp]]} />
    </>
  );
}
function FlowBox({ x, y, width, height, payload }: { x: number; y: number; width: number; height: number; payload: FlowNode & { value: number } }) {
  return (
    <g>
      <rect x={x} y={y} width={width} height={Math.max(2, height)} rx={2} fill={payload.color} />
      <text x={x + width + 7} y={y + height / 2 + 4} fontSize={12} fill="var(--ink)" stroke="var(--sheet)" strokeWidth={3} paintOrder="stroke">{payload.name} <tspan fill="var(--soft)">{count(Math.round(payload.value))}</tspan></text>
    </g>
  );
}

export const CLINIC_COLORS = ["var(--c1)", "var(--c2)", "var(--c5)", "var(--c4)", "var(--c3)"];
/** Color follows the clinic, in the order the practice lists them. */
export const clinicColor = (clinics: Clinic[], id: string) => CLINIC_COLORS[Math.max(0, clinics.findIndex((c) => c.id === id)) % CLINIC_COLORS.length];

/** Two clinics against each other. On every spoke, further out is better. */
export function ClinicRadar({ spokes, series }: { spokes: string[]; series: { name: string; color: string; values: number[]; texts: string[] }[] }) {
  const data = spokes.map((name, i) => ({ name, ...Object.fromEntries(series.map((s, j) => [`v${j}`, s.values[i]])) }));
  return (
    <>
      <Legend items={series.map(({ name, color }) => ({ name, color }))} />
      <ChartContainer config={{}} className="mx-auto mt-2 aspect-auto h-72 w-full max-w-lg" aria-hidden>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="var(--line)" />
          <PolarAngleAxis dataKey="name" tick={{ fill: "var(--soft)", fontSize: 12 }} />
          <PolarRadiusAxis domain={[0, 1]} tick={false} axisLine={false} />
          {series.map((s, j) => <Radar key={s.name} dataKey={`v${j}`} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.12} {...STILL} />)}
        </RadarChart>
      </ChartContainer>
      <NumberTable caption="The clinics compared" head={["", ...series.map((s) => s.name)]} rows={spokes.map((n, i) => [n, ...series.map((s) => s.texts[i])])} hidden={false} />
    </>
  );
}

/** What is booked for the coming days, on the band of what is usual for the weekday. */
export function LoadChart({ days, onPick, className }: { days: LoadDay[]; onPick?: (day: string) => void; className?: string }) {
  const data = days.map((d) => ({ ...d, band: [d.low, d.high] as [number, number] }));
  const thin = (d: LoadDay) => d.usual > 0 && d.booked < d.usual * 0.6;
  return (
    <>
      <Legend items={[{ name: "Booked", color: "var(--c1)" }, { name: "Far below the usual", color: "var(--bad)" }, { name: "Usual for this weekday", color: "var(--mint-line)" }]} />
      <ChartContainer config={{}} className={cn("mt-3 aspect-auto h-72 w-full", className)} aria-hidden>
        <ComposedChart data={data} margin={{ top: 6, right: 0, bottom: 0, left: 0 }} onClick={(e) => typeof e?.activeLabel === "string" && onPick?.(e.activeLabel)}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...AXIS} tickFormatter={dayShort} minTickGap={12} />
          <YAxis {...AXIS} width={32} tickCount={5} allowDecimals={false} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<LoadDay>((d) => <Tip title={dayTitle(d.day)} lines={[{ name: "Booked", value: count(d.booked), color: thin(d) ? "var(--bad)" : "var(--c1)" }, { name: "Usual", value: `${d.low} to ${d.high}`, color: "var(--mint-line)" }, { name: "Room for", value: count(d.capacity) }]} />)} />
          <Area dataKey="band" type="monotone" stroke="none" fill="var(--mint-line)" fillOpacity={0.45} {...STILL} />
          <Bar dataKey="booked" radius={[4, 4, 0, 0]} maxBarSize={26} {...STILL}>{data.map((d) => <Cell key={d.day} fill={thin(d) ? "var(--bad)" : "var(--c1)"} />)}</Bar>
        </ComposedChart>
      </ChartContainer>
      <NumberTable caption="Bookings of the next days" head={["Day", "Booked", "Usual"]} rows={days.map((d) => [dayTitle(d.day), d.booked, d.usual])} />
    </>
  );
}

/** Results of one test over time, on the band of what is usual. */
export function ResultLine({ points, low, high, unit }: { points: { day: string; value: number }[]; low: number; high: number; unit: string }) {
  const data = points.map((p) => ({ ...p, band: [low, high] as [number, number] }));
  const all = [...points.map((p) => p.value), low, high];
  const room = (Math.max(...all) - Math.min(...all)) * 0.15;
  return (
    <ChartContainer config={{}} className="aspect-auto h-40 w-full" aria-hidden>
      <ComposedChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
        <XAxis dataKey="day" {...AXIS} tickFormatter={dayShort} minTickGap={20} />
        <YAxis {...AXIS} width={40} domain={[Math.floor(Math.min(...all) - room), Math.ceil(Math.max(...all) + room)]} tickCount={4} />
        <ChartTooltip cursor={{ stroke: "var(--soft)" }} content={tip<(typeof data)[number]>((d) => <Tip title={dayTitle(d.day)} lines={[{ name: "Result", value: `${d.value} ${unit}`, color: "var(--ink)" }, { name: "Usual", value: `${low} to ${high}`, color: "var(--mint-line)" }]} />)} />
        <Area dataKey="band" stroke="none" fill="var(--mint)" {...STILL} />
        <Line dataKey="value" type="linear" stroke="var(--ink)" strokeWidth={2} dot={{ r: 3.5, fill: "var(--ink)" }} {...STILL} />
      </ComposedChart>
    </ChartContainer>
  );
}

/** Bars that stand, for months or weekdays. */
export function Columns({ rows, format = count, name, className, average, mark }: { rows: { label: string; value: number }[]; format?: (n: number) => string; name: string; className?: string; average?: number; mark?: string }) {
  return (
    <>
      <ChartContainer config={{}} className={cn("aspect-auto h-52 w-full", className)} aria-hidden>
        <BarChart data={rows} barCategoryGap="24%" margin={{ top: 20, right: 0, bottom: 0, left: 0 }}>
          <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={4} />
          <YAxis hide domain={[0, "dataMax"]} />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={tip<(typeof rows)[number]>((d) => <Tip title={d.label} lines={[{ name, value: format(d.value) }]} />)} />
          {average !== undefined && <ReferenceLine y={average} stroke="var(--soft)" strokeDasharray="6 4" />}
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={46} label={rows.length < 9 ? { position: "top", fontSize: 12, fill: "var(--ink)", formatter: ((v: number) => format(v)) as never } : undefined} {...STILL}>{rows.map((r) => <Cell key={r.label} fill={r.label === mark ? "var(--bad)" : "var(--c1)"} />)}</Bar>
        </BarChart>
      </ChartContainer>
      <NumberTable caption={name} head={["", name]} rows={rows.map((r) => [r.label, format(r.value)])} />
    </>
  );
}

/** A chart as the server describes it, in an answer or a report. */
export function ServerChart({ chart }: { chart: Chart }) {
  if (chart.kind === "WATERFALL") return <Waterfall steps={chart.slices.map((s) => ({ label: s.label, cents: s.value, kind: s.key }))} />;
  if (chart.kind === "DOTS") return <DotColumns slices={chart.slices} />;
  const text = unitText(chart.unit);
  const rows = chart.slices.map((s) => ({ name: DENIALS[s.key] ?? KINDS[s.key]?.name ?? s.label, value: s.value, text: text(s.value), color: PAYERS[s.key]?.color }));
  // Hours and weekdays keep their order, so they stand. Names lie down, where there is room for them.
  if (chart.slices.length > 4 && chart.slices.every((s) => /^\d+$/.test(s.key))) return <Columns rows={rows.map((r) => ({ label: r.name, value: r.value }))} format={text} name={chart.title} mark={undefined} />;
  return <NameBars rows={rows} />;
}
