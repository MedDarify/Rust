import type { Metadata } from "next";
import { Suspense } from "react";
import { Reports } from "@/features/quality";

export const metadata: Metadata = { title: "Quality reports" };

export default function Page() {
  return <Suspense><Reports /></Suspense>;
}
