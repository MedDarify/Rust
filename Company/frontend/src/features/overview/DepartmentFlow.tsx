"use client";

import Link from "next/link";

import { FlowKey, FlowLine } from "@/components/shared/Flow";
import { cn } from "@/lib/utils";
import type { Floor } from "@/types/analytics";
import { plural } from "@/utils/format";

/**
 * One line per department: how much waits and how much is moving. With
 * `onPick` a line opens that department's tasks; without, it is a link.
 */
export function DepartmentFlow({
  title,
  floors,
  picked,
  onPick,
  className,
}: {
  title: string;
  floors: Floor[];
  picked?: string | null;
  onPick?: (floor: Floor) => void;
  className?: string;
}) {
  const most = Math.max(1, ...floors.map((floor) => floor.todo + floor.in_progress));
  return (
    <section aria-label={title} className={cn("flex flex-col rounded-2xl bg-card p-5 sm:p-6", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 className="font-display text-xl font-medium tracking-tight">{title}</h2>
        <FlowKey className="[&>li:last-child]:hidden" />
      </div>
      <ul className="-mx-3 mt-3 flex flex-col">
        {floors.map((floor) => {
          const open = floor.todo + floor.in_progress;
          const late = floor.overdue_todo + floor.overdue_in_progress;
          const isPicked = picked === floor.department_id;
          const look = cn(
            "flex w-full flex-col gap-2 rounded-xl px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            isPicked ? "bg-brand/25" : "hover:bg-muted/70",
          );
          const inside = (
            <>
              <span className="flex w-full items-baseline gap-2 text-sm">
                <span className="truncate font-medium">{floor.department_name}</span>
                <span className="hidden truncate text-xs text-muted-foreground sm:inline">{plural(floor.people, "person", "people")}</span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                  {late > 0 && <span className="font-medium text-overdue">{late} late, </span>}
                  {open} open
                </span>
              </span>
              <span className="block w-full">
                <span className="block" style={{ width: `${open ? Math.max(12, (open / most) * 100) : 100}%` }}>
                  <FlowLine counts={{ todo: floor.todo, working: floor.in_progress, done: 0 }} />
                </span>
              </span>
            </>
          );
          return (
            <li key={floor.department_id}>
              {onPick ? (
                <button type="button" aria-pressed={isPicked} onClick={() => onPick(floor)} className={look}>
                  {inside}
                </button>
              ) : (
                <Link href={`/dashboard/departments/${floor.department_id}`} className={look}>
                  {inside}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
