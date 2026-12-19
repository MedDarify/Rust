"use client";

import { useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import type { TaskStatus } from "@/types/types";

interface DemoTask {
  id: number;
  title: string;
  assignee: string;
  status: TaskStatus;
}

const columns: Array<{ status: TaskStatus; label: string; dot: string }> = [
  { status: "TODO", label: "To do", dot: "bg-zinc-400 dark:bg-zinc-500" },
  { status: "IN_PROGRESS", label: "In progress", dot: "bg-signal" },
  { status: "DONE", label: "Done", dot: "bg-emerald-500" },
];

const next: Record<TaskStatus, { status: TaskStatus; action: string }> = {
  TODO: { status: "IN_PROGRESS", action: "Start" },
  IN_PROGRESS: { status: "DONE", action: "Finish" },
  DONE: { status: "TODO", action: "Reopen" },
};

const initialTasks: DemoTask[] = [
  { id: 1, title: "Inspect the lift in Building B", assignee: "Dana", status: "TODO" },
  { id: 2, title: "Order laptops for Engineering", assignee: "Marcus", status: "TODO" },
  { id: 3, title: "Renew the fire safety certificate", assignee: "Priya", status: "IN_PROGRESS" },
  { id: 4, title: "Welcome the two new hires", assignee: "Leo", status: "DONE" },
];

export default function TaskFlow() {
  const [tasks, setTasks] = useState(initialTasks);

  const advance = (id: number) =>
    setTasks((current) =>
      current.map((task) =>
        task.id === id ? { ...task, status: next[task.status].status } : task,
      ),
    );

  return (
    <section id="tasks" className="border-t border-line dark:border-zinc-800">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="max-w-xl font-display text-4xl font-semibold leading-tight tracking-tight text-ink dark:text-zinc-50">
          Hand out work and watch it move.
        </h2>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate dark:text-zinc-400">
          Assign a task to anyone in the company. It starts as to do, moves to in progress and ends
          as done. Try it below.
        </p>

        <LayoutGroup>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {columns.map((column) => {
              const items = tasks.filter((task) => task.status === column.status);
              return (
                <div
                  key={column.status}
                  className="min-h-60 rounded-xl border border-line bg-vellum/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50"
                >
                  <h3 className="flex items-center gap-2 px-1 pb-3 font-display text-lg font-semibold text-ink dark:text-zinc-100">
                    <span className={`h-2 w-2 rounded-full ${column.dot}`} aria-hidden="true" />
                    {column.label}
                    <span className="ml-auto font-sans text-xs font-medium text-slate dark:text-zinc-500">
                      {items.length}
                    </span>
                  </h3>
                  <ul className="space-y-3">
                    {items.map((task) => (
                      <motion.li
                        key={task.id}
                        layoutId={`task-${task.id}`}
                        layout
                        transition={{ type: "spring", stiffness: 420, damping: 36 }}
                        className="rounded-lg border border-line bg-white p-3.5 shadow-sm transition-colors hover:border-ink/40 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-600"
                      >
                        <p className="font-medium leading-snug text-ink dark:text-zinc-100">
                          {task.title}
                        </p>
                        <p className="mt-1 text-sm text-slate dark:text-zinc-400">
                          Assigned to {task.assignee}
                        </p>
                        <button
                          type="button"
                          onClick={() => advance(task.id)}
                          aria-label={`${next[task.status].action}: ${task.title}`}
                          className="mt-3 rounded-md border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-ink hover:bg-vellum dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-500 dark:hover:bg-zinc-800"
                        >
                          {next[task.status].action}
                        </button>
                      </motion.li>
                    ))}
                  </ul>
                  {items.length === 0 && (
                    <p className="px-1 py-4 text-sm text-slate dark:text-zinc-500">
                      Nothing here. Move a task in.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </LayoutGroup>
      </div>
    </section>
  );
}