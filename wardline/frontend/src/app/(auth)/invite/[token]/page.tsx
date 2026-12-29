import type { Metadata } from "next";
import { InviteForm } from "@/features/auth";

export const metadata: Metadata = { title: "Join" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <InviteForm token={(await params).token} />;
}
