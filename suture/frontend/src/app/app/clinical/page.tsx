import type { Metadata } from "next";
import { Clinical } from "@/features/clinical";

export const metadata: Metadata = { title: "Clinical" };
export default function Page() {
  return <Clinical />;
}
