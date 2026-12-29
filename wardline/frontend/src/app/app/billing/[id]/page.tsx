import type { Metadata } from "next";
import { ClaimView } from "@/features/claim";

export const metadata: Metadata = { title: "Claim" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ClaimView id={(await params).id} />;
}
