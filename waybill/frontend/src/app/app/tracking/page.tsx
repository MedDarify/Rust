import type { Metadata } from "next";
import { Tracking } from "@/features/tracking";

export const metadata: Metadata = { title: "Tracking" };
export default function Page() {
  return <Tracking />;
}
