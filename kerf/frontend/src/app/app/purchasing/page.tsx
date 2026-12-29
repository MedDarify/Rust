import type { Metadata } from "next";
import { Suspense } from "react";
import { Purchases } from "@/features/purchasing";

export const metadata: Metadata = { title: "Purchase orders" };

export default function Page() {
  return <Suspense><Purchases /></Suspense>;
}
