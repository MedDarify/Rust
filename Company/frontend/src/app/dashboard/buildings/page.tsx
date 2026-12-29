import type { Metadata } from "next";

import { BuildingsPage } from "@/features/buildings/BuildingsPage";

export const metadata: Metadata = { title: "Buildings" };

export default function Page() {
  return <BuildingsPage />;
}
