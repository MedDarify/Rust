import type { Metadata } from "next";
import { DepositPage } from "@/features/billing";

export const metadata: Metadata = { title: "Deposit" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <DepositPage id={(await params).id} />;
}
