"use client";

import { CalendarDays } from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import { useState } from "react";

import { PriorityBadge } from "@/components/shared/Badges";
import { PersonAvatar } from "@/components/shared/Person";
import { Button } from "@/components/ui/button";
import { TASK_STATUSES, TASK_STATUS_LABEL } from "@/constant/labels";
import { cn } from "@/lib/utils";
import type { Task, TaskStatus } from "@/types/types";
import { formatDay, today } from "@/utils/format";
import { NEXT_STEP, useMoveTask } from "./use-move-task";

const PAGE = 12;
/** Open work: closest due date first, undated last. Finished work: newest first. */
function inOrder(a: Task, b: Task): number {
  if (a.status === "DONE" && b.status === "DONE") return (b.completed_at ?? "").localeCompare(a.completed_at ?? "");
  return (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");
}
/** Light waits, black is moving, green is done. */
const HEAD: Record<TaskStatus, string> = {
  TODO: "bg-card",
  IN_PROGRESS: "bg-work text-work-foreground",
  DONE: "bg-brand text-brand-foreground",
};

/** Drag a card to another column, or use its button. */
export function TaskBoard({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const move = useMoveTask();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  // Cards jump to their new column at once; the server's answer follows.
  const [pending, setPending] = useState<Record<string, TaskStatus>>({});

  const change = async (task: Task, status: TaskStatus) => {
    setPending((current) => ({ ...current, [task.id]: status }));
    await move(task, status);
    setPending((current) => {
      const next = { ...current };
      delete next[task.id];
      return next;
    });
  };

  return (
    <LayoutGroup>
      <div className="grid items-start gap-3 md:grid-cols-3">
        {TASK_STATUSES.map((status) => (
          <section
            key={status}
            aria-label={TASK_STATUS_LABEL[status]}
            onDragOver={(event) => {
              event.preventDefault();
              setOver(status);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setOver(null);
              const task = tasks.find((item) => item.id === dragging);
              if (task) void change(task, status);
            }}
            className={cn(
              "min-w-0 rounded-[2rem] transition-shadow",
              over === status && dragging && "ring-3 ring-ring ring-offset-4 ring-offset-background",
            )}
          >
            <Column
              status={status}
              tasks={tasks.filter((task) => (pending[task.id] ?? task.status) === status).sort(inOrder)}
              onOpen={onOpen}
              onMove={change}
              onDrag={setDragging}
            />
          </section>
        ))}
      </div>
    </LayoutGroup>
  );
}

function Column({
  status,
  tasks,
  onOpen,
  onMove,
  onDrag,
}: {
  status: TaskStatus;
  tasks: Task[];
  onOpen: (id: string) => void;
  onMove: (task: Task, status: TaskStatus) => void;
  onDrag: (id: string | null) => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const next = NEXT_STEP[status];
  return (
    <>
      <h2 className={cn("mb-3 flex h-16 items-center justify-between gap-2 rounded-full px-7 font-medium", HEAD[status])}>
        {TASK_STATUS_LABEL[status]}
        <span className="font-display text-3xl font-medium tracking-tight tabular-nums">{tasks.length}</span>
      </h2>
      <ul className="flex flex-col gap-2">
        {tasks.slice(0, shown).map((task) => {
          const late = task.status !== "DONE" && !!task.due_date && task.due_date < today();
          return (
            <motion.li
              key={task.id}
              layout="position"
              layoutId={task.id}
              transition={{ type: "spring", stiffness: 420, damping: 36 }}
            >
              <article
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", task.title);
                  onDrag(task.id);
                }}
                onDragEnd={() => onDrag(null)}
                className="cursor-grab rounded-2xl bg-card p-4 transition-shadow hover:shadow-lg hover:shadow-black/6 active:cursor-grabbing"
              >
                <button
                  type="button"
                  onClick={() => onOpen(task.id)}
                  className="block w-full rounded-sm text-left font-medium break-words underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {task.title}
                </button>
                <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <PersonAvatar name={task.assigned_to_name} className="size-6" />
                  <span className="truncate">{task.assigned_to_name}</span>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <PriorityBadge priority={task.priority} />
                  {task.due_date && (
                    <span className={cn("flex items-center gap-1 text-xs", late ? "font-medium text-destructive" : "text-muted-foreground")}>
                      <CalendarDays aria-hidden className="size-3.5" />
                      {late ? "Late, " : ""}
                      {formatDay(task.due_date)}
                    </span>
                  )}
                  <Button
                    variant="outline"
                    size="xs"
                    className="ml-auto"
                    aria-label={`${next.action}: ${task.title}`}
                    onClick={() => onMove(task, next.status)}
                  >
                    {next.action}
                  </Button>
                </div>
              </article>
            </motion.li>
          );
        })}
      </ul>
      {tasks.length === 0 && <p className="rounded-2xl border border-dashed border-input px-4 py-8 text-center text-sm text-muted-foreground">Nothing here.</p>}
      {tasks.length > shown && (
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, tasks.length - shown)} more of {tasks.length}
        </Button>
      )}
    </>
  );
}
