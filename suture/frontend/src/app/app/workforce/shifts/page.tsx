import type { Metadata } from "next";
import { Shifts } from "@/features/staff";

export const metadata: Metadata = { title: "Shifts" };
export default function Page() {
  return <Shifts />;
}
