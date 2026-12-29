import type { Metadata } from "next";
import { RevenuePage } from "@/features/billing";

export const metadata: Metadata = { title: "Revenue" };
export default function Page() {
  return <RevenuePage />;
}
