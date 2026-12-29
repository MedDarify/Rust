import type { Metadata } from "next";

import { Allowed } from "@/components/shared/Allowed";
import { AnalyticsPage } from "@/features/analytics/AnalyticsPage";

export const metadata: Metadata = { title: "Analytics" };

export default function Page() {
  return (
    <Allowed needs="view_analytics">
      <AnalyticsPage />
    </Allowed>
  );
}
