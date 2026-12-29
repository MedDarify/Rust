"use client";

import { TextAreaField, TextField } from "@/components/shared/Field";
import { FormDialog } from "@/components/shared/FormDialog";
import { api } from "@/types/api";
import type { Company } from "@/types/types";
import { text } from "@/utils/form";

export function CompanyFormDialog({
  open,
  onOpenChange,
  company,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  company?: Company;
}) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={company ? "Edit company" : "Add company"}
      submitLabel={company ? "Save company" : "Add company"}
      successMessage={company ? "Company saved" : "Company added"}
      onSubmit={(form) => {
        const body = { name: text(form, "name"), description: text(form, "description") };
        return company ? api.companies.update(company.id, body) : api.companies.create(body);
      }}
    >
      <TextField label="Name" name="name" required maxLength={120} defaultValue={company?.name} />
      <TextAreaField label="What it does" name="description" maxLength={1000} defaultValue={company?.description} />
    </FormDialog>
  );
}
