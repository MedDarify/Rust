import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkOrders } from "@/features/production";

export const metadata: Metadata = { title: "Work orders" };

export default function Page() {
  return <Suspense><WorkOrders /></Suspense>;
}
