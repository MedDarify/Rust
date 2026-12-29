import type { Metadata } from "next";
import { TrackPage } from "@/features/track";

export const metadata: Metadata = { title: "Your delivery", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <TrackPage token={(await params).token} />;
}
