"use client";

import { Pencil, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ChartCard } from "@/components/charts/ChartCard";
import { Donut } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/BackLink";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { Person } from "@/components/shared/Person";
import { ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { TASK_STATUSES, TASK_STATUS_LABEL } from "@/constant/labels";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { STATUS_COLOR } from "@/features/tasks/colors";
import type { Department, Employee, Task } from "@/types/types";
import { DepartmentFormDialog } from "./DepartmentFormDialog";

export function DepartmentPage({ id }: { id: string }) {
  const { can } = useSession();
  const { data: department, error, mutate } = useApi<Department>(`/api/departments/${id}`);
  const { data: people } = useApi<Employee[]>("/api/employees");
  const { data: tasks } = useApi<Task[]>(can("assign_tasks") ? "/api/tasks" : null, { department_id: id });
  const [editing, setEditing] = useState(false);

  if (error && !department) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (!department) return <LoadingRows />;

  const counts = TASK_STATUSES.map((status) => ({
    key: status,
    label: TASK_STATUS_LABEL[status],
    value: tasks?.filter((task) => task.status === status).length ?? 0,
    color: STATUS_COLOR[status],
  }));
  const leads = [
    ["Manager", department.manager_id, department.manager_name],
    ["Admin", department.admin_id, department.admin_name],
    ["Product owner", department.product_owner_id, department.product_owner_name],
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      <BackLink href="/dashboard/departments">Departments</BackLink>
      <PageHeader
        title={department.name}
        description={
          <>
            {department.description && `${department.description}. `}In{" "}
            <Link href={`/dashboard/buildings/${department.building_id}`} className="underline underline-offset-4">
              {department.building_name}
            </Link>
            .
          </>
        }
      >
        {can("manage_dept") && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
        )}
      </PageHeader>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-3">
          <section aria-label="Who runs it" className="rounded-2xl bg-card p-5">
            <h2 className="mb-4 font-display text-xl font-medium tracking-tight">Who runs it</h2>
            <ul className="flex flex-col gap-3">
              {leads.map(([title, person, name]) => (
                <li key={title}>
                  {person && name ? (
                    <Person id={person} name={name} detail={title} />
                  ) : (
                    <span className="text-sm text-muted-foreground">{title}: nobody yet</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
          {can("assign_tasks") && tasks && (
            <ChartCard
              title="Tasks by status"
              empty={tasks.length === 0}
              emptyText="This department has no tasks."
              table={{ header: ["Status", "Tasks"], rows: counts.map((part) => [part.label, part.value]) }}
            >
              <Donut parts={counts} label="tasks" />
            </ChartCard>
          )}
        </div>
        <section aria-label="People" className="overflow-hidden rounded-2xl bg-card">
          <h2 className="px-4 pt-5 pb-2 font-display text-xl font-medium tracking-tight">People</h2>
          <DataTable
            label="People in this department"
            rows={people?.filter((person) => person.department_id === id)}
            rowKey={(person) => person.id}
            empty={{ icon: Users, title: "Nobody is in this department yet" }}
            columns={[
              {
                header: "Name",
                sort: (person) => person.firstname,
                cell: (person) => (
                  <Person id={person.id} name={`${person.firstname} ${person.lastname}`} detail={person.job_title} />
                ),
              },
              { header: "Email", cell: (person) => person.email, className: "hidden sm:table-cell" },
              {
                header: "Open tasks",
                numeric: true,
                sort: (person) => person.open_task_count,
                cell: (person) => person.open_task_count,
              },
            ]}
          />
        </section>
      </div>
      <DepartmentFormDialog open={editing} onOpenChange={setEditing} department={department} />
    </div>
  );
}
