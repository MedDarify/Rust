import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Settings } from "@/features/settings";
import { type Tab, TABS } from "@/lib/tabs";

export const metadata: Metadata = { title: "Settings" };
export default async function Page({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params;
  if (!Object.hasOwn(TABS, tab)) notFound();
  return <Settings tab={tab as Tab} />;
}
