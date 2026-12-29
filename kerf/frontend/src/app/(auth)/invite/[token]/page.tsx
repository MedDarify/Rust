import type { Metadata } from "next";
import { InviteForm } from "@/features/auth";

export const metadata: Metadata = { title: "Join" };

export default async function Page({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  return <InviteForm token={token} />;
}
