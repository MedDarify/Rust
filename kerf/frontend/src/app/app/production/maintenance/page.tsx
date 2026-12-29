import type { Metadata } from "next";
import { Maintenance } from "@/features/maintenance";

export const metadata: Metadata = { title: "Maintenance" };

export default function Page() {
  return <Maintenance />;
}
