import type { Metadata } from "next";
import { Decided } from "@/features/findings";

export const metadata: Metadata = { title: "Decided" };
export default function Page() {
  return <Decided />;
}
