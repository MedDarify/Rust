import type { Metadata } from "next";
import { LabsPage } from "@/features/labs";

export const metadata: Metadata = { title: "Labs" };

export default function Page() {
  return <LabsPage />;
}
