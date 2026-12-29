"use client";

import { ErrorState } from "@/components/shared/States";

/** Catches a crash inside one page; the sidebar and header keep working. */
export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={new Error("This page ran into a problem.")} onRetry={retry} />;
}
