"use client";

import { Network, Pencil, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BackLink } from "@/components/shared/BackLink";
import { DataTable } from "@/components/shared/DataTable";
import { Flow } from "@/components/shared/Flow";
import { PageHeader } from "@/components/shared/PageHeader";
import { Person } from "@/components/shared/Person";
import { EmptyState, ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { DepartmentFlow } from "@/features/overview/DepartmentFlow";
import type { Overview } from "@/types/analytics";
import type { Building, Employee } from "@/types/types";
import { plural } from "@/utils/format";
import { BuildingFormDialog } from "./BuildingFormDialog";

export function BuildingPage({ id }: { id: string }) {
  const { can } = useSession();
  const { data: building, error, mutate } = useApi<Building>(`/api/buildings/${id}`);
  const { data: overview } = useApi<Overview>("/api/analytics/overview");
  const { data: people } = useApi<Employee[]>("/api/employees");
  const [editing, setEditing] = useState(false);

  if (error && !building) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (!building) return <LoadingRows />;
  const floors = overview?.floors.filter((floor) => floor.building_id === id);

  return (
    <div className="flex flex-col gap-3">
      <BackLink href="/dashboard/buildings">Buildings</BackLink>
      <PageHeader
        title={building.name}
        description={`${building.address || "No address"}. ${plural(building.department_count, "department")}, ${plural(building.employee_count, "person", "people")}.`}
      >
        {can("manage_buildings") && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
        )}
      </PageHeader>
      {!!floors?.length && (
        <Flow
          counts={{
            todo: floors.reduce((sum, floor) => sum + floor.todo, 0),
            working: floors.reduce((sum, floor) => sum + floor.in_progress, 0),
            done: floors.reduce((sum, floor) => sum + floor.done, 0),
          }}
        />
      )}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {!floors ? (
          <LoadingRows />
        ) : floors.length ? (
          <DepartmentFlow title="Departments here" floors={floors} />
        ) : (
          <section aria-label="Departments" className="rounded-2xl bg-card p-5">
            <EmptyState icon={Network} title="No departments here yet">
              Add one from the{" "}
              <Link className="underline" href="/dashboard/departments">
                departments page
              </Link>
              .
            </EmptyState>
          </section>
        )}
        <section aria-label="People" className="overflow-hidden rounded-2xl bg-card">
          <h2 className="px-4 pt-5 pb-2 font-display text-xl font-medium tracking-tight">People here</h2>
          <DataTable
            label="People here"
            rows={people?.filter((person) => person.building_id === id)}
            rowKey={(person) => person.id}
            pageSize={10}
            empty={{ icon: Users, title: "Nobody works here yet" }}
            columns={[
              {
                header: "Name",
                sort: (person) => person.firstname,
                cell: (person) => (
                  <Person id={person.id} name={`${person.firstname} ${person.lastname}`} detail={person.job_title} />
                ),
              },
              { header: "Department", sort: (person) => person.department_name, cell: (person) => person.department_name },
            ]}
          />
        </section>
      </div>
      <BuildingFormDialog open={editing} onOpenChange={setEditing} building={building} />
    </div>
  );
}
