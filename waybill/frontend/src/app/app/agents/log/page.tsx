import type { Metadata } from "next";
import { LogPage } from "@/features/log";

export const metadata: Metadata = { title: "Log" };
export default function Page() {
  return <LogPage />;
}
