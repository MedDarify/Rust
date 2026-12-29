import type { Metadata } from "next";
import { Suppliers } from "@/features/purchasing";

export const metadata: Metadata = { title: "Suppliers" };

export default function Page() {
  return <Suppliers />;
}
