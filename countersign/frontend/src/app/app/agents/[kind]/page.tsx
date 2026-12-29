import type { Metadata } from "next";
import { AgentPage } from "@/features/agent";

export const metadata: Metadata = { title: "Agent" };

export default function Page() {
  return <AgentPage />;
}
