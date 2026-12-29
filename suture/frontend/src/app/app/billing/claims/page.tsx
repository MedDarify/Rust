import type { Metadata } from "next";
import { Claims } from "@/features/billing";

export const metadata: Metadata = { title: "Claims" };
export default function Page() {
  return <Claims />;
}
