import type { Metadata } from "next";
import { ClaimPage } from "@/features/billing";

export const metadata: Metadata = { title: "Claim" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ClaimPage id={(await params).id} />;
}
