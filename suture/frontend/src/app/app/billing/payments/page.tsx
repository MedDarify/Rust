import type { Metadata } from "next";
import { DepositsPage } from "@/features/billing";

export const metadata: Metadata = { title: "Deposits" };
export default function Page() {
  return <DepositsPage />;
}
