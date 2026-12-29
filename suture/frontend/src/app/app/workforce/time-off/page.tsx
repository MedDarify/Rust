import type { Metadata } from "next";
import { TimeOffPage } from "@/features/staff";

export const metadata: Metadata = { title: "Time off" };
export default function Page() {
  return <TimeOffPage />;
}
