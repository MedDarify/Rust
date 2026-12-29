import type { Metadata } from "next";
import { BriefPage } from "@/features/brief";

export const metadata: Metadata = { title: "Daily brief" };

export default function Page() {
  return <BriefPage />;
}
