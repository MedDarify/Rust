"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { PriorityBadge, TaskStatusBadge } from "@/components/shared/Badges";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Person } from "@/components/shared/Person";
import { ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Task } from "@/types/types";
import { formatDate, formatDateTime } from "@/utils/format";
import { TaskFormDialog } from "./TaskFormDialog";
import { NEXT_STEP, useMoveTask } from "./use-move-task";

export function TaskDetails({ id, onClose }: { id: string | null; onClose: () => void }) {
  return (
    <Sheet open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
        {id && <Details id={id} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function Details({ id, onClose }: { id: string; onClose: () => void }) {
  const { session, can } = useSession();
  const { data: task, error, mutate } = useApi<Task>(`/api/tasks/${id}`, {}, { shouldRetryOnError: false });
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const move = useMoveTask();

  if (!task) {
    return (
      <>
        <SheetHeader>
          <SheetTitle>Task</SheetTitle>
          <SheetDescription className="sr-only">Details of one task</SheetDescription>
        </SheetHeader>
        {error ? <ErrorState error={error} onRetry={() => mutate()} /> : <LoadingRows />}
      </>
    );
  }

  const mayEdit = can("assign_tasks") || task.assigned_by === session.employee.id;
  const next = NEXT_STEP[task.status];
  const facts: Array<[string, React.ReactNode]> = [
    ["Status", <TaskStatusBadge key="status" status={task.status} />],
    ["Priority", <PriorityBadge key="priority" priority={task.priority} />],
    ["Due", task.due_date ? formatDate(task.due_date) : "No due date"],
    ["Given out", formatDateTime(task.created_at)],
    ...(task.completed_at ? [["Finished", formatDateTime(task.completed_at)] as [string, string]] : []),
  ];

  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle className="font-display text-2xl leading-tight font-medium break-words">{task.title}</SheetTitle>
        <SheetDescription>{task.department_name}</SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-6 px-4 pb-6">
        {task.description && <p className="text-sm break-words whitespace-pre-line">{task.description}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Who does it</p>
            <Person id={task.assigned_to} name={task.assigned_to_name} />
          </div>
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Given by</p>
            <Person id={task.assigned_by} name={task.assigned_by_name} />
          </div>
        </div>
        <dl className="divide-y border-y text-sm">
          {facts.map(([name, value]) => (
            <div key={name} className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => move(task, next.status)}>{next.action} task</Button>
          {mayEdit && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil /> Edit
              </Button>
              <Button variant="destructive" onClick={() => setDeleting(true)}>
                <Trash2 /> Delete
              </Button>
            </>
          )}
        </div>
      </div>
      <TaskFormDialog open={editing} onOpenChange={setEditing} task={task} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this task?"
        description={`“${task.title}” will be gone for everyone.`}
        confirmLabel="Delete task"
        successMessage="Task deleted"
        onConfirm={async () => {
          await api.tasks.remove(task.id);
          onClose();
        }}
      />
    </>
  );
}
