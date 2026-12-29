"use client";

import { ClipboardList } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Person } from "@/components/shared/Person";
import { EmptyState } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TASK_STATUS_LABEL } from "@/constant/labels";
import { NEXT_STEP, useMoveTask } from "@/features/tasks/use-move-task";
import { cn } from "@/lib/utils";
import type { Task } from "@/types/types";
import { daysBetween, formatDay, plural, today } from "@/utils/format";
import { isLate } from "./DecisionList";

/** Late work first, then what is in progress. */
function byUrgency(a: Task, b: Task): number {
  const rank = (task: Task) => (isLate(task) ? 0 : task.status === "IN_PROGRESS" ? 1 : 2);
  return rank(a) - rank(b) || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");
}

/** Open tasks as a list. Your own come with a button to move them along. */
export function TaskRows({ label, tasks, mine }: { label: string; tasks: Task[]; mine?: boolean }) {
  const move = useMoveTask();
  const [busy, setBusy] = useState<string | null>(null);

  if (tasks.length === 0) {
    return (
      <EmptyState icon={ClipboardList} title="No open tasks">
        {mine ? "Tasks given to you show up here." : "Nobody in this department has open work right now."}
      </EmptyState>
    );
  }
  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-0">Task</TableHead>
          {!mine && <TableHead className="hidden sm:table-cell">Who</TableHead>}
          <TableHead className="text-right">Due</TableHead>
          {mine && (
            <TableHead className="pr-0">
              <span className="sr-only">Actions</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {[...tasks].sort(byUrgency).map((task) => (
          <TableRow key={task.id} className="hover:bg-transparent">
            <TableCell className="w-full max-w-0 py-3 pl-0">
              <span className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cn(
                    "size-3 shrink-0 rounded-full",
                    task.status === "IN_PROGRESS" ? "bg-work" : "bg-chart-idle",
                  )}
                />
                <span className="min-w-0">
                  <Link
                    href={`/dashboard/tasks?task=${task.id}`}
                    className="block truncate rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {task.title}
                  </Link>
                  <span className="block truncate text-xs text-muted-foreground">
                    {TASK_STATUS_LABEL[task.status]}
                    {!mine && <span className="sm:hidden">, {task.assigned_to_name}</span>}
                  </span>
                </span>
              </span>
            </TableCell>
            {!mine && (
              <TableCell className="hidden sm:table-cell">
                <Person id={task.assigned_to} name={task.assigned_to_name} />
              </TableCell>
            )}
            <TableCell className={cn("text-right tabular-nums", !mine && "pr-0")}>
              {!task.due_date ? (
                <span className="text-muted-foreground">No date</span>
              ) : isLate(task) ? (
                <span className="font-medium text-overdue">
                  {plural(daysBetween(task.due_date, today()) - 1, "day")} late
                </span>
              ) : (
                formatDay(task.due_date)
              )}
            </TableCell>
            {mine && (
              <TableCell className="pr-0 text-right">
                <Button
                  variant="outline"
                  disabled={busy === task.id}
                  aria-label={`${NEXT_STEP[task.status].action}: ${task.title}`}
                  onClick={async () => {
                    setBusy(task.id);
                    await move(task, NEXT_STEP[task.status].status);
                    setBusy(null);
                  }}
                >
                  {NEXT_STEP[task.status].action}
                </Button>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
