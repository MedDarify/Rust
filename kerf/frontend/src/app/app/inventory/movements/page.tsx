import type { Metadata } from "next";
import { Suspense } from "react";
import { Movements } from "@/features/inventory";

export const metadata: Metadata = { title: "Movements" };

export default function Page() {
  return <Suspense><Movements /></Suspense>;
}
