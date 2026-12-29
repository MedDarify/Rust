"use client";

import { ClipboardList, KeyRound, Pencil, Plus, UserRoundCheck, UserRoundX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BackLink } from "@/components/shared/BackLink";
import { AccountBadge, PriorityBadge, TaskStatusBadge } from "@/components/shared/Badges";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { Flow } from "@/components/shared/Flow";
import { PersonAvatar } from "@/components/shared/Person";
import { ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { PERMISSION_LABEL, TASK_STATUSES } from "@/constant/labels";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { TaskFormDialog } from "@/features/tasks/TaskFormDialog";
import { api } from "@/types/api";
import type { Employee, Task } from "@/types/types";
import { formatDate, formatDateTime, formatMoney, roleLabel } from "@/utils/format";
import { AccessDialog } from "./AccessDialog";
import { EmployeeFormDialog } from "./EmployeeFormDialog";

export function EmployeePage({ id }: { id: string }) {
  const { session, can } = useSession();
  const { data: person, error, mutate } = useApi<Employee>(`/api/employees/${id}`);
  const isMe = id === session.employee.id;
  const seesTasks = can("assign_tasks") || (isMe && can("read_tasks"));
  const { data: tasks } = useApi<Task[]>(seesTasks ? "/api/tasks" : null, { assigned_to: id });
  const [open, setOpen] = useState<"edit" | "access" | "task" | "account" | null>(null);
  const close = () => setOpen(null);

  if (error && !person) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (!person) return <LoadingRows />;

  const name = `${person.firstname} ${person.lastname}`;
  const facts: Array<[string, React.ReactNode]> = [
    [
      "Email",
      <a key="mail" href={`mailto:${person.email}`} className="break-all underline underline-offset-4">
        {person.email}
      </a>,
    ],
    ["Phone", person.phone || "None"],
    ["Username", person.username],
    [
      "Department",
      <Link key="dept" href={`/dashboard/departments/${person.department_id}`} className="underline underline-offset-4">
        {person.department_name}
      </Link>,
    ],
    [
      "Building",
      <Link key="building" href={`/dashboard/buildings/${person.building_id}`} className="underline underline-offset-4">
        {person.building_name}
      </Link>,
    ],
    ["Age", person.age],
    ...(person.salary === null
      ? []
      : [["Salary", person.salary > 0 ? formatMoney(person.salary) : "Not set"] as [string, string]]),
    ["Joined", formatDate(person.created_at)],
    ["Last sign-in", person.last_login_at ? formatDateTime(person.last_login_at) : "Never"],
  ];

  return (
    <div className="flex flex-col gap-3">
      <BackLink href="/dashboard/employees">People</BackLink>
      <div className="mb-4 flex flex-wrap items-center gap-5">
        <PersonAvatar name={name} className="size-20 [&_[data-slot=avatar-fallback]]:text-2xl" />
        <div className="min-w-0">
          <h1 className="font-display text-4xl leading-none font-medium tracking-tight sm:text-5xl">{name}</h1>
          <p className="mt-2.5 flex flex-wrap items-center gap-2 text-muted-foreground">
            {person.job_title || "No job title"} <AccountBadge active={person.is_active} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {can("manage_people") && (
            <Button variant="outline" onClick={() => setOpen("edit")}>
              <Pencil /> Edit
            </Button>
          )}
          {can("manage_roles") && !isMe && (
            <Button variant="outline" onClick={() => setOpen("access")}>
              <KeyRound /> Access
            </Button>
          )}
          {can("manage_people") && !isMe && (
            <Button variant="outline" onClick={() => setOpen("account")}>
              {person.is_active ? <UserRoundX /> : <UserRoundCheck />}
              {person.is_active ? "Deactivate" : "Reactivate"}
            </Button>
          )}
          {can("assign_tasks") && person.is_active && (
            <Button onClick={() => setOpen("task")}>
              <Plus /> New task
            </Button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-3">
          <section aria-label="Details" className="rounded-2xl bg-card p-5">
            <h2 className="mb-2 font-display text-xl font-medium tracking-tight">Details</h2>
            <dl className="divide-y text-sm">
              {facts.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6 py-2.5">
                  <dt className="shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-label="Access" className="rounded-2xl bg-card p-5 text-sm">
            <h2 className="mb-2 font-display text-xl font-medium tracking-tight">Access</h2>
            <p>{person.roles.map(roleLabel).join(", ") || "No roles"}</p>
            {person.permissions.length > 0 && (
              <p className="mt-2 text-muted-foreground">
                Also given: {person.permissions.map((item) => PERMISSION_LABEL[item] ?? item).join(", ")}
              </p>
            )}
          </section>
        </div>
        {seesTasks && (
          <div className="flex min-w-0 flex-col gap-3">
            {!!tasks?.length && (
              <Flow
                counts={{
                  todo: tasks.filter((task) => task.status === "TODO").length,
                  working: tasks.filter((task) => task.status === "IN_PROGRESS").length,
                  done: tasks.filter((task) => task.status === "DONE").length,
                }}
              />
            )}
            <section aria-label="Tasks" className="overflow-hidden rounded-2xl bg-card">
              <h2 className="px-4 pt-5 pb-2 font-display text-xl font-medium tracking-tight">Tasks</h2>
              <DataTable
                label={`Tasks of ${name}`}
                rows={tasks}
                rowKey={(task) => task.id}
                empty={{ icon: ClipboardList, title: `${person.firstname} has no tasks` }}
                columns={[
                  {
                    header: "Task",
                    sort: (task) => task.title.toLowerCase(),
                    cell: (task) => (
                      <Link href={`/dashboard/tasks?task=${task.id}`} className="font-medium underline-offset-4 hover:underline">
                        {task.title}
                      </Link>
                    ),
                  },
                  {
                    header: "Status",
                    sort: (task) => TASK_STATUSES.indexOf(task.status),
                    cell: (task) => <TaskStatusBadge status={task.status} />,
                  },
                  {
                    header: "Priority",
                    cell: (task) => <PriorityBadge priority={task.priority} />,
                    className: "hidden md:table-cell",
                  },
                  {
                    header: "Due",
                    sort: (task) => task.due_date ?? "9999",
                    cell: (task) => (task.due_date ? formatDate(task.due_date) : "None"),
                    className: "hidden sm:table-cell",
                  },
                ]}
              />
            </section>
          </div>
        )}
      </div>

      <EmployeeFormDialog open={open === "edit"} onOpenChange={close} employee={person} />
      <AccessDialog open={open === "access"} onOpenChange={close} employee={person} />
      <TaskFormDialog open={open === "task"} onOpenChange={close} assignTo={person.id} />
      <ConfirmDialog
        open={open === "account"}
        onOpenChange={close}
        title={person.is_active ? `Deactivate ${name}?` : `Reactivate ${name}?`}
        description={
          person.is_active
            ? "They are signed out at once and can't sign in. Their tasks and history stay."
            : "They can sign in again with their old password."
        }
        confirmLabel={person.is_active ? "Deactivate" : "Reactivate"}
        successMessage={person.is_active ? "Account deactivated" : "Account reactivated"}
        onConfirm={() => api.employees.update(person.id, { is_active: !person.is_active })}
      />
    </div>
  );
}
