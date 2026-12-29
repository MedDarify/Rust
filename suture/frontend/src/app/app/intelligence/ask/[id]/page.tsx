import type { Metadata } from "next";
import { AnswerPage } from "@/features/findings";

export const metadata: Metadata = { title: "Answer" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <AnswerPage id={(await params).id} />;
}
