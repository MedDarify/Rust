"use client";

import useSWR from "swr";

import { SelectField } from "@/components/shared/Field";
import { request } from "@/core/http";
import { useSession } from "@/core/session";
import type { Company } from "@/types/types";

/** Lets a super admin say which company something new belongs to. */
export function CompanyField() {
  const { session, companyId } = useSession();
  const { data } = useSWR<Company[]>("/api/companies", request);
  return (
    <SelectField label="Company" name="company_id" required defaultValue={companyId ?? session.company.id}>
      {(data ?? [session.company]).map((company) => (
        <option key={company.id} value={company.id}>
          {company.name}
        </option>
      ))}
    </SelectField>
  );
}
