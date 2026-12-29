import type { Metadata } from "next";
import { Ask } from "@/features/findings";

export const metadata: Metadata = { title: "Ask" };
export default function Page() {
  return <Ask />;
}
