import type { Metadata } from "next";
import { Suspense } from "react";
import { Suggestions } from "@/features/agents";

export const metadata: Metadata = { title: "Suggestions" };

export default function Page() {
  return <Suspense><Suggestions /></Suspense>;
}
