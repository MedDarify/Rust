import type { Metadata } from "next";
import { Rules } from "@/features/agents";

export const metadata: Metadata = { title: "Rules of the agents" };

export default function Page() {
  return <Rules />;
}
