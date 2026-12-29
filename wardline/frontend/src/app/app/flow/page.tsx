import type { Metadata } from "next";
import { FlowPage } from "@/features/flow";

export const metadata: Metadata = { title: "Patient flow" };

export default function Page() {
  return <FlowPage />;
}
