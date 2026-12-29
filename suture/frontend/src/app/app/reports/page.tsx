import type { Metadata } from "next";
import { Analytics } from "@/features/reports";

export const metadata: Metadata = { title: "Analytics" };
export default function Page() {
  return <Analytics />;
}
