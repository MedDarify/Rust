import type { Metadata } from "next";
import { Suspense } from "react";
import { Orders } from "@/features/sales";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {
  return <Suspense><Orders /></Suspense>;
}
