import type { Metadata } from "next";
import { BillingMonth } from "@/features/billing";

export const metadata: Metadata = { title: "Billing" };
export default function Page() {
  return <BillingMonth />;
}
