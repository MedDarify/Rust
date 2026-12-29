"use client";

import { useNotify } from "@/core/notify";
import { useRefresh } from "@/core/use-api";
import { api } from "@/types/api";
import type { Task, TaskStatus } from "@/types/types";

export function useMoveTask() {
  const notify = useNotify();
  const refresh = useRefresh();
  return async (task: Task, status: TaskStatus) => {
    if (task.status === status) return;
    try {
      await api.tasks.update(task.id, { status });
    } catch (error) {
      notify.error(`Couldn't move “${task.title}”`, error);
    }
    await refresh();
  };
}

/** The next step for a task, and what the button for it says. */
export const NEXT_STEP: Record<TaskStatus, { status: TaskStatus; action: string }> = {
  TODO: { status: "IN_PROGRESS", action: "Start" },
  IN_PROGRESS: { status: "DONE", action: "Finish" },
  DONE: { status: "TODO", action: "Reopen" },
};
