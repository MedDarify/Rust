import type { Metadata } from "next";
import { Decided } from "@/features/agents";

export const metadata: Metadata = { title: "Decided suggestions" };

export default function Page() {
  return <Decided />;
}
