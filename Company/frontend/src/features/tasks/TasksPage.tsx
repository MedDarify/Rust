"use client";

import { ClipboardList, Columns3, Download, List, Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";

import { PriorityBadge, TaskStatusBadge } from "@/components/shared/Badges";
import { DataTable, type Column } from "@/components/shared/DataTable";
import { Select } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { Person } from "@/components/shared/Person";
import { SearchInput } from "@/components/shared/SearchInput";
import { Segmented } from "@/components/shared/Segmented";
import { EmptyState, ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_STATUSES, TASK_STATUS_LABEL } from "@/constant/labels";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { useNew } from "@/core/use-new";
import type { Task } from "@/types/types";
import { downloadCsv } from "@/utils/csv";
import { formatDate, today } from "@/utils/format";
import { TaskBoard } from "./TaskBoard";
import { TaskDetails } from "./TaskDetails";
import { TaskFormDialog } from "./TaskFormDialog";

/** Filters live in the address, so a filtered list can be shared or bookmarked. */
export function TasksPage() {
  const { session, can } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const who = params.get("who") ?? "";
  const due = params.get("due") ?? "";
  const priority = params.get("priority") ?? "";
  const view = params.get("view") === "list" ? "list" : "board";

  const [query, setQuery] = useState("");
  const [creating, setCreating] = useNew();
  const words = useDeferredValue(query.trim().toLowerCase());
  const { data, error, mutate } = useApi<Task[]>("/api/tasks");

  const set = (name: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  };

  const tasks = useMemo(() => {
    const now = today();
    const week = today(7);
    return data?.filter((task) => {
      if (who === "me" && task.assigned_to !== session.employee.id) return false;
      if (who === "given" && task.assigned_by !== session.employee.id) return false;
      if (priority && task.priority !== priority) return false;
      const open = task.status !== "DONE" && task.due_date;
      if (due === "late" && !(open && open < now)) return false;
      if (due === "week" && !(open && open >= now && open <= week)) return false;
      return !words || `${task.title} ${task.assigned_to_name} ${task.department_name}`.toLowerCase().includes(words);
    });
  }, [data, who, due, priority, words, session.employee.id]);

  const filtered = !!(who || due || priority || words);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Tasks" description="Drag a card to move it along, or use the button on it.">
        <Button
          variant="outline"
          disabled={!tasks?.length}
          onClick={() =>
            downloadCsv(
              "tasks.csv",
              ["Title", "Status", "Priority", "Due", "Who does it", "Given by", "Department", "Given out", "Finished"],
              (tasks ?? []).map((task) => [
                task.title,
                TASK_STATUS_LABEL[task.status],
                TASK_PRIORITY_LABEL[task.priority],
                task.due_date,
                task.assigned_to_name,
                task.assigned_by_name,
                task.department_name,
                task.created_at,
                task.completed_at,
              ]),
            )
          }
        >
          <Download /> Download CSV
        </Button>
        {can("assign_tasks") && (
          <Button onClick={() => setCreating(true)}>
            <Plus /> New task
          </Button>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput label="Search tasks" value={query} onChange={setQuery} />
        <Select aria-label="Whose tasks" className="w-auto" value={who} onChange={(event) => set("who", event.target.value)}>
          <option value="">{can("assign_tasks") ? "Everyone's tasks" : "All my tasks"}</option>
          <option value="me">Given to me</option>
          <option value="given">Given by me</option>
        </Select>
        <Select aria-label="Due date" className="w-auto" value={due} onChange={(event) => set("due", event.target.value)}>
          <option value="">Any due date</option>
          <option value="late">Late</option>
          <option value="week">Due in 7 days</option>
        </Select>
        <Select
          aria-label="Priority"
          className="w-auto"
          value={priority}
          onChange={(event) => set("priority", event.target.value)}
        >
          <option value="">Any priority</option>
          {TASK_PRIORITIES.map((item) => (
            <option key={item} value={item}>
              {TASK_PRIORITY_LABEL[item]}
            </option>
          ))}
        </Select>
        <Segmented
          label="View"
          className="ml-auto"
          value={view}
          onChange={(next) => set("view", next === "list" ? "list" : null)}
          options={[
            { value: "board", label: "Board", icon: Columns3 },
            { value: "list", label: "List", icon: List },
          ]}
        />
      </div>

      {error && !tasks ? (
        <ErrorState error={error} onRetry={() => mutate()} />
      ) : !tasks ? (
        <LoadingRows />
      ) : data?.length === 0 ? (
        <div className="rounded-2xl bg-card">
          <EmptyState icon={ClipboardList} title="No tasks yet">
            {can("assign_tasks") ? "Give out the first one with “New task”." : "Tasks given to you show up here."}
          </EmptyState>
        </div>
      ) : view === "board" ? (
        <TaskBoard tasks={tasks} onOpen={(id) => set("task", id)} />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-card">
          <DataTable
            label="Tasks"
            columns={listColumns((id) => set("task", id))}
            rows={tasks}
            rowKey={(task) => task.id}
            filtered={filtered}
            empty={{ icon: ClipboardList, title: "No tasks yet" }}
          />
        </div>
      )}

      <TaskFormDialog open={creating && can("assign_tasks")} onOpenChange={setCreating} />
      <TaskDetails id={params.get("task")} onClose={() => set("task", null)} />
    </div>
  );
}

function listColumns(onOpen: (id: string) => void): Column<Task>[] {
  return [
    {
      header: "Task",
      sort: (task) => task.title.toLowerCase(),
      cell: (task) => (
        <button
          type="button"
          onClick={() => onOpen(task.id)}
          className="max-w-xs truncate rounded-sm text-left font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {task.title}
        </button>
      ),
    },
    {
      header: "Who does it",
      sort: (task) => task.assigned_to_name,
      cell: (task) => <Person id={task.assigned_to} name={task.assigned_to_name} detail={task.department_name} />,
    },
    {
      header: "Status",
      sort: (task) => TASK_STATUSES.indexOf(task.status),
      cell: (task) => <TaskStatusBadge status={task.status} />,
    },
    {
      header: "Priority",
      sort: (task) => TASK_PRIORITIES.indexOf(task.priority),
      cell: (task) => <PriorityBadge priority={task.priority} />,
      className: "hidden md:table-cell",
    },
    {
      header: "Due",
      sort: (task) => task.due_date ?? "9999",
      cell: (task) => (task.due_date ? formatDate(task.due_date) : <span className="text-muted-foreground">None</span>),
      className: "hidden md:table-cell",
    },
  ];
}
