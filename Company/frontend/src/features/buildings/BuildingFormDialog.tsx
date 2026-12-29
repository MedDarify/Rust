"use client";

import { TextField } from "@/components/shared/Field";
import { FormDialog } from "@/components/shared/FormDialog";
import { useSession } from "@/core/session";
import { CompanyField } from "@/features/companies/CompanyField";
import { api } from "@/types/api";
import type { Building } from "@/types/types";
import { text } from "@/utils/form";

export function BuildingFormDialog({
  open,
  onOpenChange,
  building,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  building?: Building;
}) {
  const { session } = useSession();
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={building ? "Edit building" : "Add building"}
      submitLabel={building ? "Save building" : "Add building"}
      successMessage={building ? "Building saved" : "Building added"}
      onSubmit={(form) => {
        const body = { name: text(form, "name"), address: text(form, "address") };
        return building
          ? api.buildings.update(building.id, body)
          : api.buildings.create({ ...body, company_id: text(form, "company_id") || undefined });
      }}
    >
      {!building && session.is_super && <CompanyField />}
      <TextField label="Name" name="name" required maxLength={120} defaultValue={building?.name} />
      <TextField label="Address" name="address" maxLength={300} defaultValue={building?.address} />
    </FormDialog>
  );
}
