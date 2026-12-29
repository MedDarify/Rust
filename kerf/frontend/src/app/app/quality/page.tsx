import type { Metadata } from "next";
import { Suspense } from "react";
import { Inspections } from "@/features/quality";

export const metadata: Metadata = { title: "Inspections" };

export default function Page() {
  return <Suspense><Inspections /></Suspense>;
}
