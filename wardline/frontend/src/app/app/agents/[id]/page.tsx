import type { Metadata } from "next";
import { SuggestionView } from "@/features/suggestion";

export const metadata: Metadata = { title: "Suggestion" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <SuggestionView id={(await params).id} />;
}
