import type { Metadata } from "next";
import { Suspense } from "react";
import { FloorPage } from "@/features/floor";

export const metadata: Metadata = { title: "Shop floor" };

export default function Page() {
  return <Suspense><FloorPage /></Suspense>;
}
