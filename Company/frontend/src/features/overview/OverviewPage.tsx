"use client";

import { Building2, Plus } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { ChartCard } from "@/components/charts/ChartCard";
import { ShareRing, TrendChart } from "@/components/charts/charts";
import CountUp from "@/components/reactbits/CountUp";
import { Flow } from "@/components/shared/Flow";
import { EmptyState, ErrorState, LoadingRows } from "@/components/shared/States";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { TaskFormDialog } from "@/features/tasks/TaskFormDialog";
import type { Floor, Overview } from "@/types/analytics";
import type { LeaveRequest, Task } from "@/types/types";
import { formatDay } from "@/utils/format";
import { DecisionList, isLate } from "./DecisionList";
import { DepartmentFlow } from "./DepartmentFlow";
import { AwayToday, LatestNews, WeekAhead } from "./Rail";
import { SetupChecklist } from "./SetupChecklist";
import { TaskRows } from "./TaskRows";

export function OverviewPage() {
  const { session, can } = useSession();
  const me = session.employee.id;
  const seesEveryone = can("assign_tasks");
  const { data, error, mutate } = useApi<Overview>("/api/analytics/overview");
  const tasks = useApi<Task[]>(can("read_tasks") ? "/api/tasks" : null);
  const leave = useApi<LeaveRequest[]>("/api/leave");
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<string | null>(null);
  const [floorId, setFloorId] = useState<string | null>(null);
  const work = useRef<HTMLDivElement>(null);

  if (error && !data) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (!data) return <OverviewSkeleton />;

  const { totals, floors, weeks } = data;
  const open = (tasks.data ?? []).filter((task) => task.status !== "DONE");
  const mine = open.filter((task) => task.assigned_to === me);
  const late = open.filter((task) => isLate(task) && (seesEveryone || task.assigned_to === me));
  const requests = (leave.data ?? []).filter((request) => request.can_decide);
  const waiting = late.length + requests.length;
  const ready = (tasks.data || tasks.error || !can("read_tasks")) && (leave.data || leave.error);

  const floor = floors.find((item) => item.department_id === floorId);
  const onFloor = open.filter((task) => task.department_id === floor?.department_id);
  const current = tab === "floor" && !floor ? "waiting" : (tab ?? (waiting === 0 && mine.length > 0 ? "mine" : "waiting"));

  const pick = (next: Floor) => {
    setFloorId(next.department_id);
    setTab("floor");
    work.current?.scrollIntoView({ block: "nearest" });
  };

  const count = totals.completed_this_week - totals.completed_last_week;
  const change =
    count === 0 ? "as many as the 7 days before" : `${Math.abs(count)} ${count > 0 ? "more" : "fewer"} than the 7 days before`;
  const onTime = totals.open_tasks ? Math.round((1 - totals.overdue_tasks / totals.open_tasks) * 100) : 100;

  return (
    <div className="flex flex-col gap-3">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <h1 className="max-w-4xl font-display text-4xl leading-[1.02] font-medium tracking-tight text-balance sm:text-6xl">
          {waiting > 0 ? (
            <>
              <CountUp to={waiting} duration={1} /> {waiting === 1 ? "thing needs" : "things need"} a decision from you
            </>
          ) : ready ? (
            "Nothing is waiting on you"
          ) : (
            `Welcome back, ${session.employee.firstname}`
          )}
        </h1>
        {seesEveryone && (
          <Button size="lg" onClick={() => setCreating(true)}>
            <Plus /> New task
          </Button>
        )}
      </div>

      <Flow
        counts={{
          todo: floors.reduce((sum, item) => sum + item.todo, 0),
          working: floors.reduce((sum, item) => sum + item.in_progress, 0),
          done: totals.completed_this_week,
        }}
        doneLabel="Done in 7 days"
      />

      {can("manage_people") && seesEveryone && <SetupChecklist totals={totals} />}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-12">
        <ChartCard
          className="tile-ink md:col-span-2 xl:col-span-8"
          title="Given out and finished"
          description={`Tasks per week. ${totals.completed_this_week} finished in the last 7 days, ${change}.`}
          empty={totals.tasks === 0}
          emptyText="This fills in once tasks are given out."
          table={{
            header: ["Week of", "Given out", "Finished"],
            rows: weeks.map((week) => [formatDay(week.week), week.opened, week.completed]),
          }}
        >
          <TrendChart
            data={weeks.map((week) => ({
              week: formatDay(week.week),
              opened: week.opened,
              completed: week.completed,
            }))}
            x="week"
            className="h-72"
            series={[
              { key: "opened", label: "Given out", color: "var(--chart-2)" },
              { key: "completed", label: "Finished", color: "var(--chart-1)" },
            ]}
          />
        </ChartCard>
        <div className="tile-green flex flex-col justify-between gap-6 rounded-2xl p-5 sm:p-6 md:col-span-2 md:flex-row xl:col-span-4 xl:flex-col">
          {can("read_tasks") && <WeekAhead tasks={open} />}
          {can("approve_leave") && leave.data && <AwayToday leave={leave.data} />}
        </div>
      </div>

      <div ref={work} className="grid scroll-mt-20 items-start gap-3 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 xl:col-span-8">
          <Tabs
            value={current}
            onValueChange={(value) => setTab(String(value))}
            className="min-w-0 gap-6 rounded-2xl bg-card p-4 sm:p-6"
          >
            <TabsList className="max-w-full justify-start overflow-x-auto">
              <TabsTrigger value="waiting">
                Needs a decision <Count>{waiting}</Count>
              </TabsTrigger>
              {can("read_tasks") && (
                <TabsTrigger value="mine">
                  Your tasks <Count>{mine.length}</Count>
                </TabsTrigger>
              )}
              {floor && (
                <TabsTrigger value="floor">
                  {floor.department_name} <Count>{onFloor.length}</Count>
                </TabsTrigger>
              )}
            </TabsList>
            {/* Stays mounted, so rows you just settled keep their Undo button. */}
            <TabsContent value="waiting" keepMounted className="data-hidden:hidden">
              {ready ? <DecisionList late={late} leave={requests} openTasks={open} /> : <LoadingRows />}
            </TabsContent>
            <TabsContent value="mine">
              {tasks.data ? <TaskRows mine label="Your tasks" tasks={mine} /> : <LoadingRows />}
            </TabsContent>
            {floor && (
              <TabsContent value="floor">
                <TaskRows label={`Open tasks in ${floor.department_name}`} tasks={onFloor} />
                <Link
                  href={`/dashboard/departments/${floor.department_id}`}
                  className="mt-4 inline-block text-sm font-medium text-good underline-offset-4 hover:underline"
                >
                  Open the {floor.department_name} page
                </Link>
              </TabsContent>
            )}
          </Tabs>
          <LatestNews />
        </div>

        <aside aria-label="At a glance" className="grid min-w-0 gap-3 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
          <section aria-label="On time" className="flex items-center gap-5 rounded-2xl bg-card p-5 sm:p-6">
            <ShareRing share={onTime} label="on time" className="h-32 shrink-0" />
            <div>
              <h2 className="font-display text-xl font-medium tracking-tight">Open tasks on time</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {totals.overdue_tasks
                  ? `${totals.overdue_tasks} of ${totals.open_tasks} are past their date.`
                  : "None is past its date."}
              </p>
            </div>
          </section>
          {floors.length ? (
            <DepartmentFlow
              title="Open work by department"
              floors={floors}
              className="md:col-span-2 xl:col-span-1"
              picked={current === "floor" ? floorId : null}
              onPick={seesEveryone && tasks.data ? pick : undefined}
            />
          ) : (
            <div className="rounded-2xl bg-card md:col-span-2 xl:col-span-1">
              <EmptyState
                icon={Building2}
                title="No departments yet"
                action={
                  <Link href="/dashboard/departments" className={buttonVariants()}>
                    Add a department
                  </Link>
                }
              >
                Add a building and a department, and their work shows up here.
              </EmptyState>
            </div>
          )}
        </aside>
      </div>

      <TaskFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function Count({ children }: { children: number }) {
  return <span className="text-xs tabular-nums opacity-70">{children}</span>;
}

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-3">
      <Skeleton className="mb-5 h-16 max-w-2xl rounded-2xl" />
      <Skeleton className="h-20 rounded-full" />
      <Skeleton className="h-80 rounded-2xl" />
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
