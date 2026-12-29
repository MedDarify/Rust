"use client";

import { Pencil, WalletCards } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { ChartCard } from "@/components/charts/ChartCard";
import { ColumnBars, RankedBars } from "@/components/charts/charts";
import { DataTable } from "@/components/shared/DataTable";
import { TextField } from "@/components/shared/Field";
import { FormDialog } from "@/components/shared/FormDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { Person } from "@/components/shared/Person";
import { SearchInput } from "@/components/shared/SearchInput";
import { ErrorState, LoadingRows } from "@/components/shared/States";
import { StatRow } from "@/components/shared/StatTile";
import { Button } from "@/components/ui/button";
import { currency } from "@/config/site";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Payroll } from "@/types/analytics";
import type { Employee } from "@/types/types";
import { text } from "@/utils/form";
import { formatMoney, plural } from "@/utils/format";

export function PayrollPage() {
  const { data, error, mutate } = useApi<Payroll>("/api/analytics/payroll");
  const people = useApi<Employee[]>("/api/employees");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Employee | null>(null);
  const words = useDeferredValue(query.trim().toLowerCase());

  if (error && !data) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (!data) return <LoadingRows />;
  const { totals, by_department, bands } = data;
  const empty = totals.people === 0;
  const money = { prefix: `${currency} ` };

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Payroll" description="Salaries of everyone with an active account. Only people who manage salaries see this page." />
      <StatRow
        stats={[
          { label: "All salaries", value: Math.round(totals.total), ...money, detail: plural(totals.people, "person", "people") },
          { label: "Average", value: Math.round(totals.average), ...money },
          { label: "Middle salary", value: Math.round(totals.median), ...money, detail: "Half earn more, half earn less" },
          { label: "No salary set", value: totals.unset, detail: "Left out of the averages" },
        ]}
      />
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard
          title="Salaries by department"
          description={`Total, in ${currency}`}
          empty={empty}
          table={{
            header: ["Department", "People", "Total", "Average"],
            rows: by_department.map((row) => [row.department_name, row.people, Math.round(row.total), Math.round(row.average)]),
          }}
        >
          <RankedBars
            compact
            label="Total"
            data={by_department.map((row) => ({ name: row.department_name, value: Math.round(row.total) }))}
          />
        </ChartCard>
        <ChartCard
          title="Average by department"
          description={`Per person, in ${currency}`}
          empty={empty}
          table={{
            header: ["Department", "Average"],
            rows: by_department.map((row) => [row.department_name, Math.round(row.average)]),
          }}
        >
          <RankedBars
            compact
            label="Average"
            color="var(--chart-2)"
            data={[...by_department]
              .sort((a, b) => b.average - a.average)
              .map((row) => ({ name: row.department_name, value: Math.round(row.average) }))}
          />
        </ChartCard>
        <ChartCard
          title="People by salary"
          description={`Bands in ${currency}`}
          empty={empty}
          className="lg:col-span-2 xl:col-span-1"
          table={{ header: ["Band", "People"], rows: bands.map((band) => [band.name, band.count]) }}
        >
          <ColumnBars
            label="People"
            data={bands.map((band) => ({ name: band.name, value: band.count }))}
          />
        </ChartCard>
      </div>
      <SearchInput label="Search people" value={query} onChange={setQuery} />
      <div className="overflow-hidden rounded-2xl bg-card">
        <DataTable
          label="Salaries"
          rows={people.data?.filter((person) =>
            `${person.firstname} ${person.lastname} ${person.department_name}`.toLowerCase().includes(words),
          )}
          rowKey={(person) => person.id}
          error={people.error}
          onRetry={() => people.mutate()}
          filtered={!!words}
          empty={{ icon: WalletCards, title: "No people yet" }}
          columns={[
            {
              header: "Name",
              sort: (person) => person.firstname,
              cell: (person) => (
                <Person id={person.id} name={`${person.firstname} ${person.lastname}`} detail={person.job_title} />
              ),
            },
            {
              header: "Department",
              sort: (person) => person.department_name,
              cell: (person) => person.department_name,
              className: "hidden sm:table-cell",
            },
            {
              header: "Salary",
              numeric: true,
              sort: (person) => person.salary ?? 0,
              cell: (person) =>
                person.salary ? formatMoney(person.salary) : <span className="text-muted-foreground">Not set</span>,
            },
            {
              header: "",
              numeric: true,
              cell: (person) => (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Change salary of ${person.firstname} ${person.lastname}`}
                  onClick={() => setEditing(person)}
                >
                  <Pencil />
                </Button>
              ),
            },
          ]}
        />
      </div>
      <FormDialog
        open={editing !== null}
        onOpenChange={() => setEditing(null)}
        title={`Salary of ${editing?.firstname ?? ""} ${editing?.lastname ?? ""}`}
        submitLabel="Save salary"
        successMessage="Salary saved"
        onSubmit={(form) => api.employees.update(editing!.id, { salary: Number(text(form, "salary")) })}
      >
        <TextField
          label={`Salary (${currency})`}
          name="salary"
          type="number"
          min={0}
          step="any"
          required
          defaultValue={editing?.salary ?? ""}
        />
      </FormDialog>
    </div>
  );
}
