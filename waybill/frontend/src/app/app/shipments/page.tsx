import type { Metadata } from "next";
import { Shipments } from "@/features/shipments";

export const metadata: Metadata = { title: "Shipments" };
export default function Page() {
  return <Shipments />;
}
