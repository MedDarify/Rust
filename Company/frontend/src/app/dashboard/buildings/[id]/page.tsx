import type { Metadata } from "next";

import { BuildingPage } from "@/features/buildings/BuildingPage";

export const metadata: Metadata = { title: "Building" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BuildingPage id={encodeURIComponent(id)} />;
}
