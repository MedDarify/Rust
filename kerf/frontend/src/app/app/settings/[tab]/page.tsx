import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Settings } from "@/features/settings";
import { type Tab, TABS } from "@/lib/tabs";

export const metadata: Metadata = { title: "Settings" };

export default async function Page({ params }: PageProps<"/app/settings/[tab]">) {
  const { tab } = await params;
  if (!Object.hasOwn(TABS, tab)) notFound();
  return <Suspense><Settings key={tab} tab={tab as Tab} /></Suspense>;
}
