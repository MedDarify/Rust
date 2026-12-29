import type { Metadata } from "next";
import { Suspense } from "react";
import { Lots } from "@/features/inventory";

export const metadata: Metadata = { title: "Lots" };

export default function Page() {
  return <Suspense><Lots /></Suspense>;
}
