"use client";

import { Download, Pencil, Trash2, UserPlus, Users } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { AccountBadge } from "@/components/shared/Badges";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable, type Column } from "@/components/shared/DataTable";
import { Select } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { Person } from "@/components/shared/Person";
import { RowMenu } from "@/components/shared/RowMenu";
import { SearchInput } from "@/components/shared/SearchInput";
import { Button } from "@/components/ui/button";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { useNew } from "@/core/use-new";
import { api } from "@/types/api";
import type { Employee } from "@/types/types";
import { downloadCsv } from "@/utils/csv";
import { roleLabel } from "@/utils/format";
import { EmployeeFormDialog } from "./EmployeeFormDialog";

export function EmployeesPage() {
  const { session, can } = useSession();
  const mayManage = can("manage_people");
  const { data, error, mutate } = useApi<Employee[]>("/api/employees");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [adding, setAdding] = useNew();
  const [editing, setEditing] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState<Employee | null>(null);
  const words = useDeferredValue(query.trim().toLowerCase());

  const departments = [...new Map(data?.map((person) => [person.department_id, person.department_name]))].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  // Forget a department that is not in the company now being viewed.
  const chosen = departments.some(([id]) => id === department) ? department : "";
  const rows = data?.filter(
    (person) =>
      (!chosen || person.department_id === chosen) &&
      `${person.firstname} ${person.lastname} ${person.username} ${person.email} ${person.job_title}`
        .toLowerCase()
        .includes(words),
  );

  const columns: Column<Employee>[] = [
    {
      header: "Name",
      sort: (person) => `${person.firstname} ${person.lastname}`,
      cell: (person) => (
        <Person id={person.id} name={`${person.firstname} ${person.lastname}`} detail={person.job_title || person.username} />
      ),
    },
    {
      header: "Department",
      sort: (person) => person.department_name,
      cell: (person) => person.department_name,
      className: "hidden sm:table-cell",
    },
    {
      header: "Roles",
      cell: (person) => person.roles.map(roleLabel).join(", ") || "None",
      className: "hidden lg:table-cell",
    },
    {
      header: "Open tasks",
      numeric: true,
      sort: (person) => person.open_task_count,
      cell: (person) => person.open_task_count,
      className: "hidden md:table-cell",
    },
    { header: "Account", sort: (person) => (person.is_active ? 0 : 1), cell: (person) => <AccountBadge active={person.is_active} /> },
    {
      header: "",
      numeric: true,
      cell: (person) =>
        mayManage && (
          <RowMenu
            label={`${person.firstname} ${person.lastname}`}
            actions={[
              { label: "Edit", icon: Pencil, onSelect: () => setEditing(person) },
              person.id !== session.employee.id && {
                label: "Delete",
                icon: Trash2,
                destructive: true,
                onSelect: () => setDeleting(person),
              },
            ]}
          />
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="People" description="Everyone in the company, where they work and what they can do.">
        <Button
          variant="outline"
          disabled={!rows?.length}
          onClick={() =>
            downloadCsv(
              "people.csv",
              ["First name", "Last name", "Job title", "Department", "Building", "Email", "Phone", "Roles", "Active"],
              (rows ?? []).map((person) => [
                person.firstname,
                person.lastname,
                person.job_title,
                person.department_name,
                person.building_name,
                person.email,
                person.phone,
                person.roles.map(roleLabel).join(", "),
                person.is_active ? "Yes" : "No",
              ]),
            )
          }
        >
          <Download /> Download CSV
        </Button>
        {mayManage && (
          <Button onClick={() => setAdding(true)}>
            <UserPlus /> Add person
          </Button>
        )}
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        <SearchInput label="Search people" value={query} onChange={setQuery} />
        <Select aria-label="Department" className="w-auto" value={chosen} onChange={(event) => setDepartment(event.target.value)}>
          <option value="">All departments</option>
          {departments.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      </div>
      <div className="overflow-hidden rounded-2xl bg-card">
        <DataTable
          label="People"
          rows={rows}
          rowKey={(person) => person.id}
          columns={columns}
          error={error}
          onRetry={() => mutate()}
          filtered={!!(words || chosen)}
          empty={{ icon: Users, title: "No people yet" }}
        />
      </div>
      <EmployeeFormDialog open={adding && mayManage} onOpenChange={setAdding} />
      <EmployeeFormDialog open={editing !== null} onOpenChange={() => setEditing(null)} employee={editing ?? undefined} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={`Delete ${deleting?.firstname ?? ""} ${deleting?.lastname ?? ""}?`}
        description="Their account and time off history go for good. People with tasks can't be deleted; deactivate them instead."
        confirmLabel="Delete person"
        successMessage="Person deleted"
        onConfirm={() => api.employees.remove(deleting!.id)}
      />
    </div>
  );
}
