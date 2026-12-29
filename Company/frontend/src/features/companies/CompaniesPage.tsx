"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { AddPlace, PlaceCard, PlaceGrid } from "@/components/shared/PlaceCard";
import { RowMenu } from "@/components/shared/RowMenu";
import { ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Company } from "@/types/types";
import { formatDate } from "@/utils/format";
import { CompanyFormDialog } from "./CompanyFormDialog";

export function CompaniesPage() {
  const router = useRouter();
  const { session, companyId, setCompanyId } = useSession();
  const { data, error, mutate } = useApi<Company[]>("/api/companies");
  const [form, setForm] = useState<{ company?: Company } | null>(null);
  const [deleting, setDeleting] = useState<Company | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Companies" description="Every company on this installation. Only super admins see this page.">
        <Button onClick={() => setForm({})}>
          <Plus /> Add company
        </Button>
      </PageHeader>
      {error && !data ? (
        <ErrorState error={error} onRetry={() => mutate()} />
      ) : !data ? (
        <LoadingRows />
      ) : (
        <PlaceGrid label="Companies">
          {data.map((company) => (
            <PlaceCard
              key={company.id}
              name={company.name}
              detail={company.description}
              numbers={[
                { value: company.employee_count, label: company.employee_count === 1 ? "person" : "people" },
                { value: company.building_count, label: company.building_count === 1 ? "building" : "buildings" },
              ]}
              footer={
                <div className="flex items-center justify-between gap-3">
                  <Button
                    variant="outline"
                    aria-label={`View only ${company.name}`}
                    onClick={() => {
                      setCompanyId(company.id);
                      router.push("/dashboard");
                    }}
                  >
                    View only this
                  </Button>
                  <p className="text-xs text-muted-foreground">Added {formatDate(company.created_at)}</p>
                </div>
              }
              menu={
                <RowMenu
                  label={company.name}
                  actions={[
                    { label: "Edit", icon: Pencil, onSelect: () => setForm({ company }) },
                    company.id !== session.company.id && {
                      label: "Delete",
                      icon: Trash2,
                      destructive: true,
                      onSelect: () => setDeleting(company),
                    },
                  ]}
                />
              }
            />
          ))}
          <AddPlace onClick={() => setForm({})}>Add a company</AddPlace>
        </PlaceGrid>
      )}
      <CompanyFormDialog open={form !== null} onOpenChange={() => setForm(null)} company={form?.company} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? "this company"}?`}
        description={`All of it goes for good: ${deleting?.employee_count ?? 0} people, ${deleting?.building_count ?? 0} buildings, and every department and task.`}
        confirmLabel="Delete company"
        successMessage="Company deleted"
        onConfirm={async () => {
          await api.companies.remove(deleting!.id);
          if (companyId === deleting!.id) setCompanyId(null);
        }}
      />
    </div>
  );
}
