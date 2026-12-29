"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";

import { NotificationStack } from "@/components/affectui/NotificationStack";
import { Person } from "@/components/shared/Person";
import { useNotifications } from "@/features/notifications/NotificationList";
import { cn } from "@/lib/utils";
import type { LeaveRequest, Task } from "@/types/types";
import { addDays, formatDate, formatDay, formatWeekday, plural, today } from "@/utils/format";

const MAX_BLOCKS = 4;

function Title({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-display text-xl font-medium tracking-tight">{children}</h2>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

/** One block per task due on each of the coming seven days. */
export function WeekAhead({ tasks }: { tasks: Task[] }) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = today(index);
    return { day, count: tasks.filter((task) => task.due_date === day).length };
  });
  const total = days.reduce((sum, { count }) => sum + count, 0);

  return (
    <section aria-label="Due this week" className="flex flex-1 flex-col">
      <Title note={plural(total, "task")}>Due in 7 days</Title>
      <ol className="my-auto grid grid-cols-7 pt-4 gap-1.5">
        {days.map(({ day, count }, index) => (
          <li key={day} className="flex flex-col items-center text-xs">
            <span className="sr-only">
              {formatDate(day)}: {plural(count, "task")}
            </span>
            <span aria-hidden className="flex h-24 w-full flex-col items-center justify-end gap-1 pb-1.5">
              {count > MAX_BLOCKS && <span className="text-muted-foreground">+{count - MAX_BLOCKS}</span>}
              {Array.from({ length: Math.min(count, MAX_BLOCKS) }, (_, block) => (
                <span key={block} className="h-4 w-full rounded-full bg-chart-1" />
              ))}
            </span>
            <span aria-hidden className={cn("mt-1.5 font-medium", index === 0 && "underline underline-offset-4")}>
              {formatWeekday(day)}
            </span>
            <span aria-hidden className="text-muted-foreground">
              {Number(day.slice(8))}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function AwayToday({ leave }: { leave: LeaveRequest[] }) {
  const now = today();
  const away = leave.filter((item) => item.status === "APPROVED" && item.start_date <= now && item.end_date >= now);
  return (
    <section aria-label="Away today" className="min-w-52">
      <Title>Away today</Title>
      {away.length ? (
        <ul className="mt-3 flex flex-col gap-3">
          {away.map((item) => (
            <li key={item.id}>
              <Person
                id={item.employee_id}
                name={item.employee_name}
                detail={`${item.department_name}, back ${formatDay(addDays(item.end_date, 1))}`}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Everyone is in.</p>
      )}
    </section>
  );
}

// Hands this project's colors to the AffectUI component.
const colors = {
  "--aui-surface": "var(--card)",
  "--aui-ink": "var(--foreground)",
  "--aui-muted": "var(--muted-foreground)",
  "--aui-border": "var(--border)",
  "--aui-blue": "var(--brand)",
  "--aui-subtle": "var(--muted)",
  "--aui-focus": "var(--ring)",
  "--aui-font": "inherit",
  "--aui-radius-lg": "16px",
} as React.CSSProperties;

const PATTERN: Record<string, "orbit" | "grid" | "rays"> = { task: "grid", task_done: "rays", leave: "orbit" };

/** Unread news, one card at a time. Closing a card marks it as read. */
export function LatestNews() {
  const router = useRouter();
  const { items, markRead } = useNotifications();
  const notices = useMemo(
    () =>
      (items ?? [])
        .filter((item) => !item.read_at)
        .slice(0, 5)
        .map((item) => ({
          id: item.id,
          title: item.title,
          text: item.body,
          pattern: PATTERN[item.kind] ?? ("grid" as const),
          action: { label: "Open", onClick: () => router.push(item.link || "/dashboard/notifications") },
        })),
    [items, router],
  );
  if (notices.length === 0) return null;
  return (
    <section aria-label="Latest for you" className="rounded-2xl bg-card p-5 sm:p-6">
      <Title note={`${notices.length} unread`}>Latest for you</Title>
      <div style={colors} className="mt-3">
        <NotificationStack notices={notices} onDismiss={(notice) => void markRead(notice.id)} className="max-w-none!" />
      </div>
    </section>
  );
}
