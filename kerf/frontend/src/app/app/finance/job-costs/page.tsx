import type { Metadata } from "next";
import { Suspense } from "react";
import { JobCosts } from "@/features/finance";

export const metadata: Metadata = { title: "Job costs" };

export default function Page() {
  return <Suspense><JobCosts /></Suspense>;
}
