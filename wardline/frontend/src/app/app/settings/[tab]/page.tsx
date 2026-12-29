import type { Metadata } from "next";
import { SettingsPage } from "@/features/settings";

export const metadata: Metadata = { title: "Settings" };

export default async function Page({ params }: { params: Promise<{ tab: string }> }) {
  return <SettingsPage tab={(await params).tab} />;
}
