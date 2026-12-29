import type { Metadata } from "next";
import { InvitePage } from "@/features/auth";

export const metadata: Metadata = { title: "Join a store" };

export default function Page() {
  return <InvitePage />;
}
