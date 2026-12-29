"use client";

import { Bell, CalendarDays, CircleCheck, ClipboardList, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState, ErrorState, LoadingRows } from "@/components/shared/States";
import { api } from "@/types/api";
import { useApi } from "@/core/use-api";
import { useNotify } from "@/core/notify";
import { cn } from "@/lib/utils";
import type { UserNotification } from "@/types/types";
import { formatAgo } from "@/utils/format";

const ICON: Record<string, LucideIcon> = { task: ClipboardList, task_done: CircleCheck, leave: CalendarDays };

/** Checks for news every 30 seconds while the page is visible. */
export function useNotifications() {
  const notify = useNotify();
  const { data, error, mutate } = useApi<UserNotification[]>("/api/notifications", {}, { refreshInterval: 30_000 });
  const unread = data?.filter((item) => !item.read_at).length ?? 0;

  const change = async (action: Promise<void>) => {
    try {
      await action;
      await mutate();
    } catch (cause) {
      notify.error("Couldn't update notifications", cause);
    }
  };
  return {
    items: data,
    error,
    unread,
    retry: () => mutate(),
    markRead: (id: string) => change(api.notifications.markRead(id)),
    markAllRead: () => change(api.notifications.markAllRead()),
  };
}

export function NotificationList({
  limit,
  onOpen,
  state,
}: {
  limit?: number;
  onOpen?: () => void;
  state: ReturnType<typeof useNotifications>;
}) {
  const { items, error, retry, markRead } = state;
  if (error && !items) return <ErrorState error={error} onRetry={retry} />;
  if (!items) return <LoadingRows rows={3} />;
  if (items.length === 0) {
    return (
      <EmptyState icon={Bell} title="You're all caught up">
        New tasks and decisions about your time off show up here.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y">
      {items.slice(0, limit).map((item) => {
        const Icon = ICON[item.kind] ?? Bell;
        return (
          <li key={item.id}>
            <Link
              href={item.link || "/dashboard/notifications"}
              onClick={() => {
                if (!item.read_at) void markRead(item.id);
                onOpen?.();
              }}
              className="flex items-start gap-3 px-4 py-3 outline-none hover:bg-muted/60 focus-visible:bg-muted"
            >
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full",
                  item.read_at ? "bg-muted text-muted-foreground" : "bg-brand text-brand-foreground",
                )}
              >
                <Icon aria-hidden className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm", !item.read_at && "font-medium")}>
                  {item.title}
                  {!item.read_at && <span className="sr-only"> (unread)</span>}
                </span>
                <span className="block truncate text-sm text-muted-foreground">{item.body}</span>
              </span>
              <time dateTime={item.created_at} className="shrink-0 text-xs text-muted-foreground">
                {formatAgo(item.created_at)}
              </time>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
