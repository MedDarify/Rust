import type { Metadata } from "next";
import { SharedReportPage } from "@/features/shared-report";

export const metadata: Metadata = { title: "Weekly report" };

export default function Page() {
  return <SharedReportPage />;
}
