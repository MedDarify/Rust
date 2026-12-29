"use client";

import { ChartNoAxesColumn, Table2 } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Card } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";

export const GRID = { stroke: "var(--line)", vertical: false } as const;
export const AXIS = { tickLine: false, axisLine: false, tick: { fill: "var(--soft)", fontSize: 12 } } as const;

/** The small box that follows the pointer. */
export function Tip({ title, lines }: { title: string; lines: { name: string; value: string; color?: string }[] }) {
  return (
    <div className="min-w-36 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium">{title}</p>
      {lines.map((l) => (
        <p key={l.name} className="flex items-center gap-1.5 leading-5">
          {l.color && <span className="size-2 rounded-full" style={{ background: l.color }} />}
          <span className="text-soft">{l.name}</span>
          <span className="figure ml-auto pl-4 font-medium">{l.value}</span>
        </p>
      ))}
    </div>
  );
}
type TipProps<T> = { active?: boolean; payload?: readonly { payload?: T }[] };
export const tip = <T,>(render: (d: T) => React.ReactNode) =>
  function ChartTip({ active, payload }: TipProps<T>) {
    const d = payload?.[0]?.payload;
    return active && d ? render(d) : null;
  };

export type Numbers = { head: string[]; rows: (string | number)[][] };
/** The same numbers as a table. */
function NumberTable({ caption, head, rows }: Numbers & { caption: string }) {
  return (
    <div className="quiet-scroll max-h-72 overflow-auto rounded-xl border" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-panel text-left text-xs text-soft"><tr>{head.map((h, i) => <th key={h} scope="col" className={cn("px-3 py-2 font-medium", i && "text-right")}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className={cn("px-3 py-1.5", j && "figure text-right")}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function Legend({ items, className }: { items: { name: string; color: string; value?: string }[]; className?: string }) {
  return <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft", className)}>{items.map((i) => <li key={i.name} className="flex items-center gap-1.5"><span aria-hidden className="h-1 w-3 rounded-full" style={{ background: i.color }} />{i.name}{i.value && <span className="figure font-medium text-ink">{i.value}</span>}</li>)}</ul>;
}

/** A chart in a card. One press shows its numbers as a table. */
export function ChartCard({ title, note, legend, numbers, className, children }: { title: string; note?: React.ReactNode; legend?: React.ComponentProps<typeof Legend>["items"]; numbers: Numbers; className?: string; children: React.ReactNode }) {
  const [table, setTable] = useState(false);
  const Icon = table ? ChartNoAxesColumn : Table2;
  const label = table ? "Show the chart" : "Show the numbers";
  return (
    <Card title={title} note={note} className={className} action={<span className="flex items-center gap-4">{legend && !table && <Legend items={legend} className="hidden sm:flex" />}<Button variant="ghost" size="icon-sm" aria-label={`${label}: ${title}`} title={label} onClick={() => setTable(!table)}><Icon /></Button></span>}>
      {table ? <NumberTable caption={title} {...numbers} /> : <>{children}{legend && <Legend items={legend} className="sm:hidden" />}</>}
    </Card>
  );
}
