"use client";

import { Network, Pencil, Plus, Trash2 } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { AddPlace, PlaceCard, PlaceGrid } from "@/components/shared/PlaceCard";
import { Person } from "@/components/shared/Person";
import { RowMenu } from "@/components/shared/RowMenu";
import { SearchInput } from "@/components/shared/SearchInput";
import { EmptyState, ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Overview } from "@/types/analytics";
import type { Department } from "@/types/types";
import { DepartmentFormDialog } from "./DepartmentFormDialog";

export function DepartmentsPage() {
  const { can } = useSession();
  const mayManage = can("manage_dept");
  const { data, error, mutate } = useApi<Department[]>("/api/departments");
  const { data: overview } = useApi<Overview>("/api/analytics/overview");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ department?: Department } | null>(null);
  const [deleting, setDeleting] = useState<Department | null>(null);
  const words = useDeferredValue(query.trim().toLowerCase());
  const rows = data?.filter((item) => `${item.name} ${item.building_name} ${item.manager_name ?? ""}`.toLowerCase().includes(words));
  const work = (id: string) => {
    const floor = overview?.floors.find((item) => item.department_id === id);
    return floor && { todo: floor.todo, working: floor.in_progress, done: 0 };
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Departments" description="Teams, the building they sit in and who runs them.">
        {mayManage && (
          <Button onClick={() => setForm({})}>
            <Plus /> Add department
          </Button>
        )}
      </PageHeader>
      <SearchInput label="Search departments" value={query} onChange={setQuery} />
      {error && !rows ? (
        <ErrorState error={error} onRetry={() => mutate()} />
      ) : !rows ? (
        <LoadingRows />
      ) : rows.length === 0 && (words || !mayManage) ? (
        <EmptyState icon={Network} title={words ? "Nothing matches" : "No departments yet"} />
      ) : (
        <PlaceGrid label="Departments">
          {rows.map((department) => (
            <PlaceCard
              key={department.id}
              name={department.name}
              href={`/dashboard/departments/${department.id}`}
              detail={
                <>
                  {department.description}
                  <span className="block text-foreground">{department.building_name}</span>
                </>
              }
              numbers={[
                { value: department.employee_count, label: department.employee_count === 1 ? "person" : "people" },
                { value: department.open_task_count, label: department.open_task_count === 1 ? "open task" : "open tasks" },
              ]}
              counts={work(department.id)}
              footer={
                department.manager_id && department.manager_name ? (
                  <Person id={department.manager_id} name={department.manager_name} detail="Manager" />
                ) : (
                  <p className="flex h-9 items-center text-sm text-muted-foreground">No manager yet</p>
                )
              }
              menu={
                mayManage && (
                  <RowMenu
                    label={department.name}
                    actions={[
                      { label: "Edit", icon: Pencil, onSelect: () => setForm({ department }) },
                      { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setDeleting(department) },
                    ]}
                  />
                )
              }
            />
          ))}
          {mayManage && !words && <AddPlace onClick={() => setForm({})}>Add a department</AddPlace>}
        </PlaceGrid>
      )}
      <DepartmentFormDialog open={form !== null} onOpenChange={() => setForm(null)} department={form?.department} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? "this department"}?`}
        description="A department that still has people can't be deleted."
        confirmLabel="Delete department"
        successMessage="Department deleted"
        onConfirm={() => api.departments.remove(deleting!.id)}
      />
    </div>
  );
}
