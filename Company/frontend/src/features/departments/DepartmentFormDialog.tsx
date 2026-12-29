"use client";

import { SelectField, TextAreaField, TextField } from "@/components/shared/Field";
import { FormDialog } from "@/components/shared/FormDialog";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Building, Department, Employee } from "@/types/types";
import { text } from "@/utils/form";

const LEADS = [
  ["manager_id", "Manager"],
  ["admin_id", "Admin"],
  ["product_owner_id", "Product owner"],
] as const;

export function DepartmentFormDialog({
  open,
  onOpenChange,
  department,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  department?: Department;
}) {
  const { data: allBuildings } = useApi<Building[]>(open ? "/api/buildings" : null);
  const { data: allPeople } = useApi<Employee[]>(open && department ? "/api/employees" : null);
  // Existing departments stay inside their company.
  const buildings = allBuildings?.filter((item) => !department || item.company_id === department.company_id);
  const people = allPeople?.filter((person) => person.company_id === department?.company_id);
  const ready = !!buildings && (!department || !!people);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={department ? "Edit department" : "Add department"}
      submitLabel={department ? "Save department" : "Add department"}
      successMessage={department ? "Department saved" : "Department added"}
      onSubmit={(form) => {
        if (!ready) throw new Error("Still loading. Try again in a moment.");
        const body = {
          name: text(form, "name"),
          description: text(form, "description"),
          building_id: text(form, "building_id"),
        };
        if (!department) return api.departments.create(body);
        return api.departments.update(department.id, {
          ...body,
          ...Object.fromEntries(LEADS.map(([field]) => [field, text(form, field) || null])),
        });
      }}
    >
      <TextField label="Name" name="name" required maxLength={120} defaultValue={department?.name} />
      <TextAreaField label="What it does" name="description" maxLength={1000} defaultValue={department?.description} />
      {/* The keys restart each list with the right choice once its options arrive. */}
      <SelectField
        key={ready ? "ready" : "loading"}
        label="Building"
        name="building_id"
        required
        defaultValue={department?.building_id ?? ""}
      >
        <option value="" disabled>
          Choose a building
        </option>
        {buildings?.map((building) => (
          <option key={building.id} value={building.id}>
            {building.name}
          </option>
        ))}
      </SelectField>
      {department && (
        <div className="grid gap-4 sm:grid-cols-3">
          {LEADS.map(([field, label]) => (
            <SelectField key={field + ready} label={label} name={field} defaultValue={department[field] ?? ""}>
              <option value="">Nobody</option>
              {people?.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.firstname} {person.lastname}
                </option>
              ))}
            </SelectField>
          ))}
        </div>
      )}
    </FormDialog>
  );
}
