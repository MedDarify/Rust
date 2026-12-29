"use client";

import { Activity as ActivityIcon, Download, SearchX } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { ChartCard } from "@/components/charts/ChartCard";
import { RankedBars, SwitchBars } from "@/components/charts/charts";
import { Pager } from "@/components/shared/DataTable";
import { Select } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { Segmented } from "@/components/shared/Segmented";
import { EmptyState, ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { ACTION_LABEL, ENTITY_LABEL, WEEKDAYS } from "@/constant/labels";
import { request, withQuery } from "@/core/http";
import { useNotify } from "@/core/notify";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import type { ActivityPage, ActivityStats } from "@/types/analytics";
import { downloadCsv } from "@/utils/csv";
import { formatDay, plural } from "@/utils/format";
import { ActivityTimeline } from "./ActivityTimeline";
import { HourHeatmap } from "./HourHeatmap";

const ACTIONS = [
  { key: "all", label: "Everything", color: "var(--chart-1)" },
  { key: "created", label: ACTION_LABEL.create, color: "var(--chart-1)" },
  { key: "updated", label: ACTION_LABEL.update, color: "var(--chart-2)" },
  { key: "deleted", label: ACTION_LABEL.delete, color: "var(--overdue)" },
  { key: "signed_in", label: ACTION_LABEL.sign_in, color: "var(--chart-3)" },
];

export function AdminPage() {
  const [days, setDays] = useState(30);
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Activity" description="Everything people did: who, what and when. Times are in your time zone.">
        <Segmented
          label="Period"
          value={days}
          onChange={setDays}
          options={[
            { value: 7, label: "7 days" },
            { value: 30, label: "30 days" },
            { value: 90, label: "90 days" },
          ]}
        />
      </PageHeader>
      <ActivityCharts days={days} />
      <ActivityLog />
    </div>
  );
}

function ActivityCharts({ days }: { days: number }) {
  const { data, error, mutate } = useApi<ActivityStats>("/api/admin/activity/stats", {
    days,
    tz_offset: -new Date().getTimezoneOffset(),
  });
  if (error && !data) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (!data) return <LoadingRows />;
  const empty = data.total === 0;

  return (
    <>
      <ChartCard
        title="Actions per day"
        description={`${data.total} by ${plural(data.active_people, "person", "people")}. The ${days} days before had ${data.previous_total}.`}
        empty={empty}
        table={{
          header: ["Day", ...ACTIONS.slice(1).map((action) => action.label)],
          rows: data.by_day.map((day) => [formatDay(day.day), day.created, day.updated, day.deleted, day.signed_in]),
        }}
      >
        <SwitchBars
          label="Kind of action"
          x="day"
          series={ACTIONS}
          data={data.by_day.map((day) => ({
            ...day,
            day: formatDay(day.day),
            all: day.created + day.updated + day.deleted + day.signed_in,
          }))}
        />
      </ChartCard>
      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard
          title="Most active people"
          empty={empty}
          table={{ header: ["Name", "Actions"], rows: data.by_actor.map((row) => [row.name, row.count]) }}
        >
          <RankedBars label="Actions" data={data.by_actor.map((row) => ({ name: row.name, value: row.count }))} />
        </ChartCard>
        <ChartCard
          title="What changed"
          empty={empty}
          table={{
            header: ["Area", "Actions"],
            rows: data.by_entity.map((row) => [ENTITY_LABEL[row.name] ?? row.name, row.count]),
          }}
        >
          <RankedBars
            label="Actions"
            color="var(--chart-2)"
            data={data.by_entity.map((row) => ({ name: ENTITY_LABEL[row.name] ?? row.name, value: row.count }))}
          />
        </ChartCard>
      </div>
      <ChartCard
        title="Busiest hours"
        description="All actions by weekday and hour"
        empty={empty}
        table={{
          header: ["Weekday", "Hour", "Actions"],
          rows: data.by_hour.map((cell) => [WEEKDAYS[cell.weekday - 1], `${cell.hour}:00`, cell.count]),
        }}
      >
        <HourHeatmap cells={data.by_hour} />
      </ChartCard>
    </>
  );
}

const PER_PAGE = 20;
const EXPORT_PAGE = 100;
const EXPORT_PAGES = 50;

function ActivityLog() {
  const { session, companyId } = useSession();
  const notify = useNotify();
  const [filters, setFilters] = useState({ q: "", action: "", entity: "" });
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const wanted = useDeferredValue(filters);
  const { data, error, mutate } = useApi<ActivityPage>("/api/admin/activity", {
    ...wanted,
    page: page + 1,
    per_page: PER_PAGE,
  });

  const filter = (change: Partial<typeof filters>) => {
    setFilters({ ...filters, ...change });
    setPage(0);
  };

  const exportAll = async () => {
    setExporting(true);
    try {
      const rows: ActivityPage["items"] = [];
      let total = Infinity;
      for (let next = 1; next <= EXPORT_PAGES && rows.length < total; next++) {
        const part = await request<ActivityPage>(
          withQuery("/api/admin/activity", { ...filters, page: next, per_page: EXPORT_PAGE, company_id: companyId }),
        );
        total = part.total;
        if (part.items.length === 0) break;
        rows.push(...part.items);
      }
      downloadCsv(
        "activity.csv",
        ["When", "Who", "Action", "Area", "What", "Company"],
        rows.map((row) => [
          row.created_at,
          row.actor_name,
          ACTION_LABEL[row.action] ?? row.action,
          ENTITY_LABEL[row.entity] ?? row.entity,
          row.summary,
          row.company_name,
        ]),
      );
      if (rows.length < total) {
        notify.success("Activity downloaded", `The newest ${rows.length} of ${total} actions. Filter to get the rest.`);
      }
    } catch (cause) {
      notify.error("Couldn't download the activity", cause);
    } finally {
      setExporting(false);
    }
  };

  const showCompany = session.is_super && !companyId;
  return (
    <section aria-label="Activity log" className="overflow-hidden rounded-2xl bg-card">
      <div className="flex flex-wrap items-center gap-2 p-5 pb-3">
        <h2 className="mr-auto font-display text-xl font-medium tracking-tight">Log</h2>
        <SearchInput label="Search the log" value={filters.q} onChange={(q) => filter({ q })} />
        <Select aria-label="Action" className="w-auto" value={filters.action} onChange={(event) => filter({ action: event.target.value })}>
          <option value="">Every action</option>
          {Object.entries(ACTION_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select aria-label="Area" className="w-auto" value={filters.entity} onChange={(event) => filter({ entity: event.target.value })}>
          <option value="">Every area</option>
          {Object.entries(ENTITY_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Button variant="outline" className="h-9" disabled={exporting || !data?.total} onClick={exportAll}>
          <Download /> {exporting ? "Preparing" : "Download CSV"}
        </Button>
      </div>
      {error && !data ? (
        <ErrorState error={error} onRetry={() => mutate()} />
      ) : !data ? (
        <LoadingRows />
      ) : data.items.length === 0 ? (
        filters.q || filters.action || filters.entity ? (
          <EmptyState icon={SearchX} title="Nothing matches">
            Try another word or clear the filters.
          </EmptyState>
        ) : (
          <EmptyState icon={ActivityIcon} title="Nothing has happened yet" />
        )
      ) : (
        <ActivityTimeline items={data.items} showCompany={showCompany} />
      )}
      {data && data.total > PER_PAGE && (
        <Pager
          page={page}
          pages={Math.ceil(data.total / PER_PAGE)}
          total={data.total}
          pageSize={PER_PAGE}
          onChange={setPage}
        />
      )}
    </section>
  );
}
