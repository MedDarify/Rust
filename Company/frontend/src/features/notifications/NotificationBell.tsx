"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { NotificationList, useNotifications } from "./NotificationList";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const state = useNotifications();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="icon-lg"
            className="relative border-transparent"
            aria-label={state.unread ? `Notifications, ${state.unread} unread` : "Notifications"}
          />
        }
      >
        <Bell />
        {state.unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-1 -right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-signal px-1 text-[11px] font-semibold text-ink"
          >
            {state.unread > 99 ? "99+" : state.unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-2rem))] gap-0 rounded-xl p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <PopoverTitle>Notifications</PopoverTitle>
          {state.unread > 0 && (
            <Button variant="link" size="sm" className="-mr-2 px-2" onClick={state.markAllRead}>
              Mark all as read
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          <NotificationList limit={6} state={state} onOpen={() => setOpen(false)} />
        </div>
        <Link
          href="/dashboard/notifications"
          onClick={() => setOpen(false)}
          className="border-t px-4 py-3 text-center text-sm font-medium outline-none hover:bg-muted/60 focus-visible:bg-muted"
        >
          See all notifications
        </Link>
      </PopoverContent>
    </Popover>
  );
}
