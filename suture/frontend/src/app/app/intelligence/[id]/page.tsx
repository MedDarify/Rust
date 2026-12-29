import type { Metadata } from "next";
import { FindingPage } from "@/features/findings";

export const metadata: Metadata = { title: "Finding" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <FindingPage id={(await params).id} />;
}
