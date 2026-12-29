"use client";

import { ChartNoAxesColumn, Table2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";

export const GRID = { stroke: "var(--line)", vertical: false } as const;
export const AXIS = { tickLine: false, axisLine: false, tick: { fill: "var(--soft)", fontSize: 12 } } as const;
export const STILL = { isAnimationActive: false } as const;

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
/** The same numbers as a table. Hidden ones are for screen readers. */
export function NumberTable({ caption, head, rows, hidden = true }: Numbers & { caption: string; hidden?: boolean }) {
  return (
    <div className={hidden ? "sr-only" : "max-h-80 overflow-auto rounded-lg border"} tabIndex={hidden ? undefined : 0}>
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-muted text-left text-xs text-soft"><tr>{head.map((h, i) => <th key={h} scope="col" className={i ? "px-3 py-2 text-right font-medium" : "px-3 py-2 font-medium"}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className={j ? "figure px-3 py-1.5 text-right" : "px-3 py-1.5"}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function Legend({ items, className }: { items: { name: string; color: string; value?: string }[]; className?: string }) {
  return <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft ${className ?? ""}`}>{items.map((i) => <li key={i.name} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[4px]" style={{ background: i.color }} />{i.name}{i.value && <span className="figure font-medium text-ink">{i.value}</span>}</li>)}</ul>;
}

/** A chart in a card. One press shows its numbers as a table. */
export function ChartPanel({ title, note, icon, numbers, className, children }: { title: string; note?: React.ReactNode; icon?: LucideIcon; numbers: Numbers; className?: string; children: React.ReactNode }) {
  const [table, setTable] = useState(false);
  const Icon = table ? ChartNoAxesColumn : Table2;
  const label = table ? "Show the chart" : "Show the numbers";
  return (
    <Panel title={title} note={note} icon={icon} className={className} action={<Button variant="ghost" size="icon-sm" aria-label={`${label}: ${title}`} title={label} onClick={() => setTable(!table)}><Icon /></Button>}>
      {table ? <NumberTable caption={title} {...numbers} hidden={false} /> : children}
    </Panel>
  );
}
