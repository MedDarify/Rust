import type { Metadata } from "next";
import { Routes } from "@/features/routes";

export const metadata: Metadata = { title: "Routes" };
export default function Page() {
  return <Routes />;
}
