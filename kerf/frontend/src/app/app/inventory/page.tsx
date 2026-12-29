import type { Metadata } from "next";
import { Suspense } from "react";
import { Stock } from "@/features/inventory";

export const metadata: Metadata = { title: "Stock" };

export default function Page() {
  return <Suspense><Stock /></Suspense>;
}
