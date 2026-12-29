"use client";

import { useState } from "react";

import { ChartCard } from "@/components/charts/ChartCard";
import { ColumnBars, Donut, GapLineChart, RankedBars, StackedBars, TrendChart } from "@/components/charts/charts";
import { Select } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { ErrorState, LoadingRows } from "@/components/shared/States";
import { StatRow } from "@/components/shared/StatTile";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LEAVE_KIND_LABEL, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/constant/labels";
import { useApi } from "@/core/use-api";
import { STATUS_COLOR } from "@/features/tasks/colors";
import type { PeopleAnalytics, TaskAnalytics } from "@/types/analytics";
import type { TaskPriority, TaskStatus } from "@/types/types";
import { formatDay, formatMonth, formatMonthYear, roleLabel } from "@/utils/format";

export function AnalyticsPage() {
  const [weeks, setWeeks] = useState(12);
  const [tab, setTab] = useState("tasks");
  return (
    <Tabs value={tab} onValueChange={(value) => setTab(String(value))} className="gap-3">
      <PageHeader title="Analytics" description="Every chart can switch to a table or download as CSV.">
        {tab === "tasks" && (
          <Select aria-label="Period" className="w-auto" value={weeks} onChange={(event) => setWeeks(Number(event.target.value))}>
            <option value={8}>Last 8 weeks</option>
            <option value={12}>Last 12 weeks</option>
            <option value={26}>Last 26 weeks</option>
            <option value={52}>Last 52 weeks</option>
          </Select>
        )}
        <TabsList>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="people">People</TabsTrigger>
        </TabsList>
      </PageHeader>
      <TabsContent value="tasks">
        <TaskCharts weeks={weeks} />
      </TabsContent>
      <TabsContent value="people">
        <PeopleCharts />
      </TabsContent>
    </Tabs>
  );
}

function TaskCharts({ weeks: length }: { weeks: number }) {
  const { data, error, mutate } = useApi<TaskAnalytics>("/api/analytics/tasks", { weeks: length });
  if (error && !data) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (!data) return <LoadingRows />;

  const { weeks, by_status, open_by_priority, workload } = data;
  const total = by_status.reduce((sum, row) => sum + row.count, 0);
  const opened = weeks.reduce((sum, week) => sum + week.opened, 0);
  const finished = weeks.reduce((sum, week) => sum + week.completed, 0);
  const days = weeks.reduce((sum, week) => sum + (week.cycle_days ?? 0) * week.completed, 0);
  const statuses = by_status.map((row) => ({
    key: row.name,
    label: TASK_STATUS_LABEL[row.name as TaskStatus],
    value: row.count,
    color: STATUS_COLOR[row.name as TaskStatus],
  }));

  return (
    <div className="flex flex-col gap-3">
      <StatRow
        stats={[
          { label: "Given out", value: opened, detail: `in ${length} weeks`, trend: weeks.map((week) => week.opened) },
          { label: "Finished", value: finished, detail: `in ${length} weeks`, trend: weeks.map((week) => week.completed) },
          { label: "Days to finish", value: finished ? days / finished : 0, decimals: 1, detail: "On average" },
          { label: "Finished per week", value: finished / length, decimals: 1, detail: "On average" },
        ]}
      />
      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard
          title="Given out and finished"
          description="Tasks per week"
          empty={total === 0}
          table={{
            header: ["Week of", "Given out", "Finished"],
            rows: weeks.map((week) => [formatDay(week.week), week.opened, week.completed]),
          }}
        >
          <TrendChart
            x="week"
            data={weeks.map((week) => ({ week: formatDay(week.week), opened: week.opened, completed: week.completed }))}
            series={[
              { key: "opened", label: "Given out", color: "var(--chart-2)" },
              { key: "completed", label: "Finished", color: "var(--chart-1)" },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Days to finish a task"
          description="Average for the tasks finished each week"
          empty={finished === 0}
          table={{
            header: ["Week of", "Days"],
            rows: weeks.map((week) => [formatDay(week.week), week.cycle_days === null ? null : +week.cycle_days.toFixed(1)]),
          }}
        >
          <GapLineChart
            x="week"
            data={weeks.map((week) => ({
              week: formatDay(week.week),
              days: week.cycle_days === null ? null : +week.cycle_days.toFixed(1),
            }))}
            series={{ key: "days", label: "Days", color: "var(--chart-1)" }}
          />
        </ChartCard>
        <ChartCard
          title="Who has the most open work"
          description="Up to ten people with open tasks"
          empty={workload.length === 0}
          emptyText="Nobody has open tasks."
          table={{
            header: ["Name", "In progress", "To do", "Past due"],
            rows: workload.map((row) => [row.name, row.in_progress, row.todo, row.overdue]),
          }}
        >
          <StackedBars
            horizontal
            x="name"
            data={workload.map((row) => ({ name: row.name, in_progress: row.in_progress, todo: row.todo }))}
            series={[
              { key: "in_progress", label: "In progress", color: "var(--chart-2)" },
              { key: "todo", label: "To do", color: "var(--chart-idle)" },
            ]}
          />
        </ChartCard>
        <div className="flex flex-col gap-3">
          <ChartCard
            title="All tasks by status"
            empty={total === 0}
            table={{ header: ["Status", "Tasks"], rows: statuses.map((part) => [part.label, part.value]) }}
          >
            <Donut parts={statuses} label="tasks" />
          </ChartCard>
          <ChartCard
            title="Open tasks by priority"
            empty={open_by_priority.every((row) => row.count === 0)}
            emptyText="Nobody has open tasks."
            table={{
              header: ["Priority", "Open tasks"],
              rows: open_by_priority.map((row) => [TASK_PRIORITY_LABEL[row.name as TaskPriority], row.count]),
            }}
          >
            <RankedBars
              label="Open tasks"
              data={open_by_priority.map((row) => ({ name: TASK_PRIORITY_LABEL[row.name as TaskPriority], value: row.count }))}
            />
          </ChartCard>
        </div>
      </div>
    </div>
  );
}

function PeopleCharts() {
  const { data, error, mutate } = useApi<PeopleAnalytics>("/api/analytics/people");
  if (error && !data) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (!data) return <LoadingRows />;
  const { headcount, by_department, by_age, by_role, leave_days } = data;
  const named = (rows: PeopleAnalytics["by_age"], label = (name: string) => name) => ({
    table: { header: ["Name", "People"], rows: rows.map((row) => [label(row.name), row.count]) },
    data: rows.map((row) => ({ name: label(row.name), value: row.count })),
  });
  const departments = named(by_department);
  const ages = named(by_age);
  const roles = named(by_role, roleLabel);
  const away = leave_days.some((month) => month.vacation + month.sick + month.personal > 0);

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <ChartCard
        title="People over time"
        className="lg:col-span-2"
        description="At the end of each month, counting accounts that still exist"
        table={{
          header: ["Month", "Joined", "People"],
          rows: headcount.map((row) => [formatMonthYear(row.month), row.joined, row.headcount]),
        }}
      >
        <TrendChart
          x="month"
          data={headcount.map((row) => ({ month: formatMonth(row.month), headcount: row.headcount }))}
          series={[{ key: "headcount", label: "People", color: "var(--chart-1)" }]}
        />
      </ChartCard>
      <ChartCard
        title="Days off taken"
        description="Approved days per month"
        empty={!away}
        emptyText="No approved time off in the last twelve months."
        table={{
          header: ["Month", "Vacation", "Sick leave", "Personal"],
          rows: leave_days.map((row) => [formatMonthYear(row.month), row.vacation, row.sick, row.personal]),
        }}
      >
        <StackedBars
          x="month"
          data={leave_days.map((row) => ({ ...row, month: formatMonth(row.month) }))}
          series={[
            { key: "vacation", label: LEAVE_KIND_LABEL.VACATION, color: "var(--chart-1)" },
            { key: "sick", label: LEAVE_KIND_LABEL.SICK, color: "var(--chart-2)" },
            { key: "personal", label: LEAVE_KIND_LABEL.PERSONAL, color: "var(--chart-3)" },
          ]}
        />
      </ChartCard>
      <ChartCard title="People by department" table={departments.table} empty={by_department.length === 0}>
        <RankedBars label="People" data={departments.data} />
      </ChartCard>
      <ChartCard title="People by age" table={ages.table}>
        <ColumnBars label="People" data={ages.data} color="var(--chart-2)" />
      </ChartCard>
      <ChartCard
        title="People by role"
        description="Someone with two roles counts twice"
        table={roles.table}
        empty={by_role.length === 0}
      >
        <RankedBars label="People" data={roles.data} color="var(--chart-1)" />
      </ChartCard>
    </div>
  );
}
