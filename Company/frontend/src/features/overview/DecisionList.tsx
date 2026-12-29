"use client";

import { Check, CircleCheckBig } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { DatePicker } from "@/components/shared/DatePicker";
import { EmptyState } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { LEAVE_KIND_LABEL } from "@/constant/labels";
import { useNotify } from "@/core/notify";
import { useSession } from "@/core/session";
import { useRefresh } from "@/core/use-api";
import { cn } from "@/lib/utils";
import { api } from "@/types/api";
import type { LeaveRequest, Task } from "@/types/types";
import { daysBetween, formatDay, today } from "@/utils/format";

/** Rows shown of each kind. The rest is one link away. */
const MAX = 4;

/** Something decided here. It keeps its row, so you can see what you did. */
interface Decided<T> {
  item: T;
  message: string;
  undo?: () => Promise<unknown>;
}
type Settled = { tasks: Record<string, Decided<Task>>; leave: Record<string, Decided<LeaveRequest>> };

export const isLate = (task: Task) => task.status !== "DONE" && !!task.due_date && task.due_date < today();

/** Rows still waiting, with the ones just decided kept in their old place. */
function merge<T extends { id: string }>(open: T[], settled: Record<string, Decided<T>>, order: (item: T) => string): T[] {
  return [...open.filter((item) => !settled[item.id]), ...Object.values(settled).map((entry) => entry.item)].sort((a, b) =>
    order(a).localeCompare(order(b)),
  );
}

export function DecisionList({ late, leave, openTasks }: { late: Task[]; leave: LeaveRequest[]; openTasks: Task[] }) {
  const { session, can } = useSession();
  const notify = useNotify();
  const refresh = useRefresh();
  const [settled, setSettled] = useState<Settled>({ tasks: {}, leave: {} });
  const [busy, setBusy] = useState<string | null>(null);
  const me = session.employee.id;

  const run = async (id: string, action: () => Promise<unknown>, done: () => void) => {
    setBusy(id);
    try {
      await action();
      done();
    } catch (cause) {
      notify.error("Couldn't save this", cause);
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const change = (task: Task, body: Parameters<typeof api.tasks.update>[1], back: typeof body, message: string) =>
    run(
      task.id,
      () => api.tasks.update(task.id, body),
      () =>
        setSettled((now) => ({
          ...now,
          tasks: { ...now.tasks, [task.id]: { item: task, message, undo: () => api.tasks.update(task.id, back) } },
        })),
    );

  const undo = (id: string, action: () => Promise<unknown>) =>
    run(id, action, () =>
      setSettled((now) => {
        const tasks = { ...now.tasks };
        delete tasks[id];
        return { ...now, tasks };
      }),
    );

  const decide = (request: LeaveRequest, status: "APPROVED" | "REJECTED") =>
    run(
      request.id,
      () => api.leave.decide(request.id, status),
      () =>
        setSettled((now) => ({
          ...now,
          leave: {
            ...now.leave,
            [request.id]: {
              item: request,
              message: status === "APPROVED" ? `Approved. ${request.employee_name} has been told.` : `Rejected. ${request.employee_name} has been told.`,
            },
          },
        })),
    );

  const tasks = merge(late, settled.tasks, (task) => task.due_date ?? "");
  const requests = merge(leave, settled.leave, (request) => request.start_date);

  if (tasks.length + requests.length === 0) {
    return (
      <EmptyState icon={CircleCheckBig} title="Nothing is waiting on you">
        Late tasks and time off requests show up here, so you can settle them on the spot.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-9">
      {tasks.length > 0 && (
        <section aria-label="Late tasks">
          <Heading note="Oldest first">Late tasks</Heading>
          <ul className="divide-y border-b">
            {tasks.slice(0, MAX).map((task) => {
              const decided = settled.tasks[task.id];
              const mayEdit = task.assigned_by === me || can("assign_tasks");
              const days = daysBetween(task.due_date ?? today(), today()) - 1;
              return (
                <Row
                  key={task.id}
                  urgent
                  count={days}
                  unit={days === 1 ? "day late" : "days late"}
                  title={task.title}
                  href={`/dashboard/tasks?task=${task.id}`}
                  decided={decided}
                  busy={busy === task.id}
                  onUndo={decided?.undo && (() => undo(task.id, decided.undo!))}
                  detail={
                    <>
                      <span className={cn(task.assigned_to === me && "font-medium text-foreground")}>
                        {task.assigned_to === me ? "You" : task.assigned_to_name}
                      </span>
                      , {task.department_name}. Was due {formatDay(task.due_date ?? today())}
                    </>
                  }
                >
                  {mayEdit && (
                    <DatePicker
                      value={null}
                      min={today()}
                      onChange={(day) =>
                        day && change(task, { due_date: day }, { due_date: task.due_date }, `Now due ${formatDay(day)}.`)
                      }
                      trigger={
                        <Button variant="outline" disabled={busy === task.id} aria-label={`Move the date of ${task.title}`} />
                      }
                    >
                      Move date
                    </DatePicker>
                  )}
                  <Button
                    variant="outline"
                    disabled={busy === task.id}
                    aria-label={`Mark ${task.title} as done`}
                    onClick={() => change(task, { status: "DONE" }, { status: task.status }, "Marked as done.")}
                  >
                    Mark done
                  </Button>
                </Row>
              );
            })}
          </ul>
          {tasks.length > MAX && (
            <Link href="/dashboard/tasks?due=late" className="mt-3 inline-block text-sm font-medium text-good underline-offset-4 hover:underline">
              See all {tasks.length} late tasks
            </Link>
          )}
        </section>
      )}

      {requests.length > 0 && (
        <section aria-label="Time off requests">
          <Heading note="Soonest first">Time off requests</Heading>
          <ul className="divide-y border-b">
            {requests.slice(0, MAX).map((request) => {
              const days = daysBetween(request.start_date, request.end_date);
              const clash = openTasks.find(
                (task) =>
                  task.assigned_to === request.employee_id &&
                  task.due_date &&
                  task.due_date >= request.start_date &&
                  task.due_date <= request.end_date,
              );
              return (
                <Row
                  key={request.id}
                  count={days}
                  unit={days === 1 ? "day" : "days"}
                  title={`${request.employee_name}, ${formatDay(request.start_date)} to ${formatDay(request.end_date)}`}
                  href={`/dashboard/employees/${request.employee_id}`}
                  decided={settled.leave[request.id]}
                  detail={
                    <>
                      {LEAVE_KIND_LABEL[request.kind]}, {request.department_name}.{" "}
                      {clash && (
                        <span className="text-foreground">
                          “{clash.title}” is due {formatDay(clash.due_date!)}, while they are away.
                        </span>
                      )}
                    </>
                  }
                >
                  <Button
                    variant="outline"
                    disabled={busy === request.id}
                    aria-label={`Reject time off for ${request.employee_name}`}
                    onClick={() => decide(request, "REJECTED")}
                  >
                    Reject
                  </Button>
                  <Button
                    disabled={busy === request.id}
                    aria-label={`Approve time off for ${request.employee_name}`}
                    onClick={() => decide(request, "APPROVED")}
                  >
                    Approve
                  </Button>
                </Row>
              );
            })}
          </ul>
          {requests.length > MAX && (
            <Link href="/dashboard/time-off" className="mt-3 inline-block text-sm font-medium text-good underline-offset-4 hover:underline">
              See all {requests.length} requests
            </Link>
          )}
        </section>
      )}
    </div>
  );
}

function Heading({ children, note }: { children: React.ReactNode; note: string }) {
  return (
    <div className="flex items-baseline gap-3 border-b pb-3">
      <h2 className="font-display text-xl font-medium tracking-tight">{children}</h2>
      <p className="text-sm text-muted-foreground">{note}</p>
    </div>
  );
}

function Row({
  count,
  unit,
  urgent,
  title,
  href,
  detail,
  decided,
  busy,
  onUndo,
  children,
}: {
  count: number;
  unit: string;
  urgent?: boolean;
  title: string;
  href: string;
  detail: React.ReactNode;
  decided?: { message: string };
  busy?: boolean;
  onUndo?: () => void;
  /** The buttons. */
  children: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 py-3.5 sm:grid-cols-[4.75rem_minmax(0,1fr)_auto]">
      {decided ? (
        <span aria-hidden className="grid size-9 place-items-center rounded-full bg-brand text-brand-foreground">
          <Check className="size-5" />
        </span>
      ) : (
        <p className="font-display text-3xl leading-none font-medium tracking-tight tabular-nums">
          {count}
          <span className={cn("mt-1 block font-sans text-xs font-normal tracking-normal", urgent ? "text-overdue" : "text-muted-foreground")}>{unit}</span>
        </p>
      )}
      <div className="min-w-0">
        <Link
          href={href}
          className={cn(
            "block truncate rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
            decided && "text-muted-foreground",
          )}
        >
          {title}
        </Link>
        <p role={decided && "status"} className="mt-0.5 text-sm text-muted-foreground">
          {decided ? decided.message : detail}
        </p>
      </div>
      <div className="col-start-2 flex flex-wrap gap-2 sm:col-start-3">
        {decided
          ? onUndo && (
              <Button variant="outline" disabled={busy} aria-label={`Undo: ${title}`} onClick={onUndo}>
                Undo
              </Button>
            )
          : children}
      </div>
    </li>
  );
}
