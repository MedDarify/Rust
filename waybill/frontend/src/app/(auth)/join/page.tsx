import type { Metadata } from "next";
import { JoinForm } from "@/features/auth";

export const metadata: Metadata = { title: "Join" };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <JoinForm token={(await searchParams).token ?? "-"} />;
}
