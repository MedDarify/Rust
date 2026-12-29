"use client";

import { Bar, BarChart, CartesianGrid, LabelList, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import type { DayCount } from "@/gen/views";
import { count, plural } from "@/lib/format";
import { CHANNELS } from "@/lib/names";
import { plainDay } from "@/lib/time";
import { AXIS, ChartCard, GRID, Tip, tip } from "./parts";

const KEYS = ["PHONE", "CHAT", "EMAIL"] as const;
type Key = (typeof KEYS)[number];
const sum = (d: DayCount) => d.PHONE + d.CHAT + d.EMAIL;
export const LEGEND = KEYS.map((k) => ({ name: CHANNELS[k].name, color: CHANNELS[k].color }));

type ShapeProps = { x?: number; y?: number; width?: number; height?: number; payload?: DayCount };
/** One thin line for every conversation, so three calls look like three. */
const lines = (key: Key) =>
  function Lines({ x = 0, y = 0, width = 0, height = 0, payload }: ShapeProps) {
    const n = payload?.[key] ?? 0;
    if (!n || height <= 0) return null;
    const step = height / n;
    if (step < 4) return <rect x={x} y={y} width={width} height={Math.max(1, height - 2)} rx={2} fill={CHANNELS[key].color} />;
    return <g fill={CHANNELS[key].color}>{Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + i * step} width={width} height={step - 2} rx={Math.min(2, (step - 2) / 2)} />)}</g>;
  };
const SHAPES = { PHONE: lines("PHONE"), CHAT: lines("CHAT"), EMAIL: lines("EMAIL") };
const ContactTip = tip<DayCount>((d) => <Tip title={plainDay(d.day, { weekday: "long", month: "long", day: "numeric" })} lines={KEYS.map((k) => ({ name: CHANNELS[k].name, value: count(d[k]), color: CHANNELS[k].color }))} />);

/** Who called, chatted and wrote, day by day. */
export function Contacts({ days, title, note, className, height = "min-h-52 flex-1" }: { days: DayCount[]; title: string; note?: string; className?: string; height?: string }) {
  const few = days.length <= 10;
  const total = days.reduce((n, d) => n + sum(d), 0);
  return (
    <ChartCard
      title={title}
      note={note ?? `${plural(total, "conversation")} in ${days.length} days`}
      legend={LEGEND}
      className={className}
      numbers={{ head: ["Day", ...KEYS.map((k) => CHANNELS[k].name), "All"], rows: days.map((d) => [plainDay(d.day, { weekday: "short", month: "short", day: "numeric" }), d.PHONE, d.CHAT, d.EMAIL, sum(d)]) }}
    >
      <ChartContainer config={{}} className={`aspect-auto w-full ${height}`}>
        <BarChart data={days} barCategoryGap={few ? "28%" : "18%"} margin={{ top: few ? 22 : 8, right: 0, bottom: 0, left: few ? 0 : -28 }} accessibilityLayer>
          {!few && <CartesianGrid {...GRID} />}
          <XAxis dataKey="day" {...AXIS} minTickGap={24} tickFormatter={(d: string) => (d === days.at(-1)?.day && few ? "Today" : plainDay(d, few ? { weekday: "short" } : undefined))} />
          <YAxis {...AXIS} hide={few} allowDecimals={false} />
          <Tooltip cursor={{ fill: "var(--panel)" }} content={<ContactTip />} />
          {KEYS.map((k) => <Bar key={k} dataKey={k} stackId="all" shape={SHAPES[k]} maxBarSize={56} animationDuration={500} />)}
          {few && <Bar dataKey={() => 0} stackId="all" maxBarSize={56} isAnimationActive={false} tooltipType="none"><LabelList valueAccessor={(e: { payload?: DayCount }) => (e.payload ? sum(e.payload) : "")} position="top" offset={8} className="fill-[var(--ink)] text-xs font-semibold" /></Bar>}
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
}

/** Seven small bars, the last one is today. */
export function Mini({ values, color, className }: { values: number[]; color: string; className?: string }) {
  const most = Math.max(1, ...values);
  return (
    <span role="img" aria-label={`The last 7 days: ${values.join(", ")}`} className={`flex h-8 items-end gap-1 ${className ?? ""}`}>
      {values.map((v, i) => <span key={i} className="w-1.5 rounded-full" style={{ height: `${Math.max(12, (v / most) * 100)}%`, background: color, opacity: i === values.length - 1 ? 1 : 0.32 }} />)}
    </span>
  );
}
