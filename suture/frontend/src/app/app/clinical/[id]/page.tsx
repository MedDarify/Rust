import type { Metadata } from "next";
import { VisitNote } from "@/features/clinical";

export const metadata: Metadata = { title: "Visit note" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <VisitNote id={(await params).id} />;
}
