"use client";

import { useId, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Label,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarRadiusAxis,
  RadialBar,
  RadialBarChart,
  Rectangle,
  type RectangleProps,
  XAxis,
  YAxis,
} from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import { formatCompact, formatNumber } from "@/utils/format";

/** One line, area or bar segment. `color` is a CSS variable such as "var(--chart-1)". */
export interface Series {
  key: string;
  label: string;
  color: string;
}

type Row = Record<string, string | number | null>;

const configOf = (series: Series[]): ChartConfig =>
  Object.fromEntries(series.map(({ key, label, color }) => [key, { label, color }]));

const grid = <CartesianGrid vertical={false} stroke="var(--chart-grid)" />;
const tick = { tickLine: false, axisLine: false, tickMargin: 8, tick: { fill: "var(--muted-foreground)" } } as const;
// Keeps legends and tooltips in the order the series are drawn, not by name.
const inOrder = () => 0;

/** Change over time, after shadcn's gradient area chart. */
export function TrendChart({
  data,
  x,
  series,
  className,
}: {
  data: Row[];
  x: string;
  series: Series[];
  className?: string;
}) {
  const id = useId();
  return (
    <ChartContainer config={configOf(series)} className={cn("aspect-auto h-64 w-full", className)}>
      <AreaChart data={data} margin={{ left: 0, right: 12, top: 8 }} accessibilityLayer>
        <defs>
          {series.map(({ key }) => (
            <linearGradient key={key} id={`${id}-${key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.45} />
              <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        {grid}
        <XAxis dataKey={x} {...tick} minTickGap={24} interval="equidistantPreserveStart" />
        <YAxis {...tick} width={34} allowDecimals={false} />
        <ChartTooltip itemSorter={inOrder} content={<ChartTooltipContent indicator="line" />} />
        {series.length > 1 && <ChartLegend itemSorter={null} content={<ChartLegendContent />} />}
        {series.map(({ key }) => (
          <Area
            key={key}
            dataKey={key}
            type="monotone"
            stroke={`var(--color-${key})`}
            fill={`url(#${id}-${key})`}
            strokeWidth={2.5}
            activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  );
}

/** A single measure with gaps where there was nothing to measure. */
export function GapLineChart({ data, x, series }: { data: Row[]; x: string; series: Series }) {
  return (
    <ChartContainer config={configOf([series])} className="aspect-auto h-64 w-full">
      <LineChart data={data} margin={{ left: 0, right: 12, top: 8 }} accessibilityLayer>
        {grid}
        <XAxis dataKey={x} {...tick} minTickGap={24} interval="equidistantPreserveStart" />
        <YAxis {...tick} width={34} />
        <ChartTooltip itemSorter={inOrder} content={<ChartTooltipContent indicator="line" />} />
        <Line
          dataKey={series.key}
          type="monotone"
          stroke={`var(--color-${series.key})`}
          strokeWidth={2}
          dot={{ r: 4, fill: `var(--color-${series.key})`, stroke: "var(--card)", strokeWidth: 2 }}
          activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
        />
      </LineChart>
    </ChartContainer>
  );
}

/** Parts stacked per period or per name. */
export function StackedBars({
  data,
  x,
  series,
  horizontal,
  height,
}: {
  data: Row[];
  x: string;
  series: Series[];
  horizontal?: boolean;
  height?: number;
}) {
  const end: [number, number, number, number] = horizontal ? [0, 8, 8, 0] : [8, 8, 0, 0];
  // The tip of every bar is round, whichever part happens to come last in it.
  const isTip = (row: Row | undefined, index: number) => series.slice(index + 1).every(({ key }) => !row?.[key]);
  return (
    <ChartContainer
      config={configOf(series)}
      className="aspect-auto w-full"
      style={{ height: height ?? (horizontal ? data.length * 38 + 56 : 256) }}
    >
      <BarChart
        data={data}
        layout={horizontal ? "vertical" : "horizontal"}
        margin={{ left: 0, right: 12, top: 8 }}
        maxBarSize={24}
        accessibilityLayer
      >
        <CartesianGrid vertical={!!horizontal} horizontal={!horizontal} stroke="var(--chart-grid)" />
        {horizontal ? (
          <>
            <XAxis type="number" {...tick} allowDecimals={false} />
            <YAxis type="category" dataKey={x} {...tick} width={118} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} {...tick} minTickGap={16} interval="equidistantPreserveStart" />
            <YAxis {...tick} width={34} allowDecimals={false} />
          </>
        )}
        <ChartTooltip itemSorter={inOrder} content={<ChartTooltipContent />} />
        <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
        {series.map(({ key }, index) => (
          <Bar
            key={key}
            dataKey={key}
            stackId="all"
            fill={`var(--color-${key})`}
            stroke="var(--card)"
            strokeWidth={1}
            shape={(props: RectangleProps & { payload?: Row }) => (
              <Rectangle {...props} radius={isTip(props.payload, index) ? end : 0} />
            )}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}

/** Named amounts side by side: one color, value at the tip. */
export function RankedBars({
  data,
  label,
  color = "var(--chart-1)",
  compact,
}: {
  data: Array<{ name: string; value: number }>;
  label: string;
  color?: string;
  compact?: boolean;
}) {
  const format = compact ? formatCompact : formatNumber;
  return (
    <ChartContainer
      config={{ value: { label, color } }}
      className="aspect-auto w-full"
      style={{ height: data.length * 38 + 12 }}
    >
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 48 }} maxBarSize={24} accessibilityLayer>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" {...tick} width={126} />
        <ChartTooltip itemSorter={inOrder} content={<ChartTooltipContent />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={8}>
          <LabelList
            dataKey="value"
            position="right"
            offset={8}
            className="fill-foreground font-medium"
            formatter={(value) => format(Number(value))}
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/** Named steps in their own order, such as ages, with the number on top. After shadcn's bar chart with labels. */
export function ColumnBars({
  data,
  label,
  color = "var(--chart-1)",
}: {
  data: Array<{ name: string; value: number }>;
  label: string;
  color?: string;
}) {
  return (
    <ChartContainer config={{ value: { label, color } }} className="aspect-auto h-64 w-full">
      <BarChart data={data} margin={{ top: 24, left: 0, right: 0 }} maxBarSize={64} accessibilityLayer>
        <XAxis dataKey="name" {...tick} interval={0} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={10}>
          <LabelList dataKey="value" position="top" offset={8} className="fill-foreground font-medium" />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/** How one whole splits, after shadcn's donut chart with text. */
export function Donut({ parts, label }: { parts: Array<Series & { value: number }>; label: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
      <ChartContainer config={configOf(parts)} className="mx-auto aspect-square h-52 shrink-0">
        <PieChart accessibilityLayer>
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
          <Pie
            data={parts.map((part) => ({ key: part.key, value: part.value, fill: part.color }))}
            dataKey="value"
            nameKey="key"
            innerRadius="66%"
            outerRadius="100%"
            startAngle={90}
            endAngle={-270}
            paddingAngle={2}
            cornerRadius={6}
            stroke="none"
          >
            <Label content={<Center value={formatNumber(total)} label={label} />} />
          </Pie>
        </PieChart>
      </ChartContainer>
      <ul className="flex min-w-44 flex-1 flex-col divide-y text-sm">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-2.5 py-2.5">
            <span aria-hidden className="size-3 rounded-full" style={{ background: part.color }} />
            <span className="flex-1">{part.label}</span>
            <span className="font-medium tabular-nums">{formatNumber(part.value)}</span>
            <span className="w-10 text-right text-muted-foreground tabular-nums">
              {total ? Math.round((part.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One share of a hundred, after shadcn's radial chart with text. */
export function ShareRing({ share, label, className }: { share: number; label: string; className?: string }) {
  return (
    <ChartContainer
      config={{ share: { label, color: "var(--chart-1)" } }}
      className={cn("aspect-square h-40", className)}
      role="img"
      aria-label={`${share}% ${label}`}
    >
      <RadialBarChart data={[{ share }]} startAngle={90} endAngle={-270} innerRadius="78%" outerRadius="100%" barSize={16}>
        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} axisLine={false} />
        <RadialBar dataKey="share" fill="var(--color-share)" background cornerRadius={8} />
        <PolarRadiusAxis tick={false} tickLine={false} axisLine={false}>
          <Label content={<Center value={`${share}%`} label={label} />} />
        </PolarRadiusAxis>
      </RadialBarChart>
    </ChartContainer>
  );
}

/** Number and word in the hole of a ring. Recharts passes the ring's `viewBox`. */
function Center({ value, label, viewBox }: { value: string; label: string; viewBox?: unknown }) {
  const { cx, cy } = (viewBox ?? {}) as { cx?: number; cy?: number };
  if (cx === undefined || cy === undefined) return null;
  return (
    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
      <tspan x={cx} y={cy - 6} className="fill-foreground font-display text-3xl font-medium">
        {value}
      </tspan>
      <tspan x={cx} y={cy + 18} className="fill-muted-foreground text-xs">
        {label}
      </tspan>
    </text>
  );
}

/** One measure at a time; the totals on top switch it. After shadcn's interactive bar chart. */
export function SwitchBars({ data, x, series, label }: { data: Row[]; x: string; series: Series[]; label: string }) {
  const [active, setActive] = useState(series[0].key);
  const total = (key: string) => data.reduce((sum, row) => sum + Number(row[key] ?? 0), 0);
  return (
    <div>
      <div role="group" aria-label={label} className="mb-5 grid grid-cols-2 gap-2 sm:flex">
        {series.map(({ key, label: name }) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === active}
            onClick={() => setActive(key)}
            className={cn(
              "flex-1 rounded-xl px-4 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
              key === active ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-secondary",
            )}
          >
            <span className="block text-xs opacity-80">{name}</span>
            <span className="mt-0.5 block font-display text-2xl leading-tight font-medium tabular-nums">
              {formatNumber(total(key))}
            </span>
          </button>
        ))}
      </div>
      <ChartContainer config={configOf(series)} className="aspect-auto h-64 w-full">
        <BarChart data={data} margin={{ left: 0, right: 0, top: 8 }} maxBarSize={36} accessibilityLayer>
          {grid}
          <XAxis dataKey={x} {...tick} minTickGap={24} interval="equidistantPreserveStart" />
          <YAxis {...tick} width={34} allowDecimals={false} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar key={active} dataKey={active} fill={`var(--color-${active})`} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ChartContainer>
    </div>
  );
}
