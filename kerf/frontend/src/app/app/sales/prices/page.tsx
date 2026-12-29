import type { Metadata } from "next";
import { Prices } from "@/features/sales";

export const metadata: Metadata = { title: "Prices" };

export default function Page() {
  return <Prices />;
}
