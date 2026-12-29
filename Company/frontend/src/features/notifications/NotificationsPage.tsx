"use client";

import { CheckCheck } from "lucide-react";

import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { NotificationList, useNotifications } from "./NotificationList";

export function NotificationsPage() {
  const state = useNotifications();
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Notifications" description="Your newest 100.">
        <Button variant="outline" disabled={state.unread === 0} onClick={state.markAllRead}>
          <CheckCheck /> Mark all as read
        </Button>
      </PageHeader>
      <div className="overflow-hidden rounded-2xl bg-card">
        <NotificationList state={state} />
      </div>
    </div>
  );
}
