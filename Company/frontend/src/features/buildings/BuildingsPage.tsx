"use client";

import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { AddPlace, PlaceCard, PlaceGrid } from "@/components/shared/PlaceCard";
import { RowMenu } from "@/components/shared/RowMenu";
import { SearchInput } from "@/components/shared/SearchInput";
import { EmptyState, ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Overview } from "@/types/analytics";
import type { Building } from "@/types/types";
import { BuildingFormDialog } from "./BuildingFormDialog";

export function BuildingsPage() {
  const { session, can, companyId } = useSession();
  const mayManage = can("manage_buildings");
  const { data, error, mutate } = useApi<Building[]>("/api/buildings");
  const { data: overview } = useApi<Overview>("/api/analytics/overview");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ building?: Building } | null>(null);
  const [deleting, setDeleting] = useState<Building | null>(null);
  const words = useDeferredValue(query.trim().toLowerCase());
  const rows = data?.filter((item) => `${item.name} ${item.address} ${item.company_name}`.toLowerCase().includes(words));
  const work = (id: string) =>
    overview?.floors
      .filter((floor) => floor.building_id === id)
      .reduce((sum, floor) => ({ ...sum, todo: sum.todo + floor.todo, working: sum.working + floor.in_progress }), {
        todo: 0,
        working: 0,
        done: 0,
      });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Buildings" description="Where your company works. Departments sit inside a building.">
        {mayManage && (
          <Button onClick={() => setForm({})}>
            <Plus /> Add building
          </Button>
        )}
      </PageHeader>
      <SearchInput label="Search buildings" value={query} onChange={setQuery} />
      {error && !rows ? (
        <ErrorState error={error} onRetry={() => mutate()} />
      ) : !rows ? (
        <LoadingRows />
      ) : rows.length === 0 && (words || !mayManage) ? (
        <EmptyState icon={Building2} title={words ? "Nothing matches" : "No buildings yet"} />
      ) : (
        <PlaceGrid label="Buildings">
          {rows.map((building) => (
            <PlaceCard
              key={building.id}
              name={building.name}
              href={`/dashboard/buildings/${building.id}`}
              detail={
                <>
                  {building.address || "No address"}
                  {session.is_super && !companyId && <span className="block text-foreground">{building.company_name}</span>}
                </>
              }
              numbers={[
                { value: building.employee_count, label: building.employee_count === 1 ? "person" : "people" },
                { value: building.department_count, label: building.department_count === 1 ? "department" : "departments" },
              ]}
              counts={work(building.id)}
              menu={
                mayManage && (
                  <RowMenu
                    label={building.name}
                    actions={[
                      { label: "Edit", icon: Pencil, onSelect: () => setForm({ building }) },
                      { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setDeleting(building) },
                    ]}
                  />
                )
              }
            />
          ))}
          {mayManage && !words && <AddPlace onClick={() => setForm({})}>Add a building</AddPlace>}
        </PlaceGrid>
      )}
      <BuildingFormDialog open={form !== null} onOpenChange={() => setForm(null)} building={form?.building} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? "this building"}?`}
        description="Its empty departments go with it. A building that still has people can't be deleted."
        confirmLabel="Delete building"
        successMessage="Building deleted"
        onConfirm={() => api.buildings.remove(deleting!.id)}
      />
    </div>
  );
}
