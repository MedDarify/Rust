import type { Metadata } from "next";
import { Rules } from "@/features/findings";

export const metadata: Metadata = { title: "Rules" };
export default function Page() {
  return <Rules />;
}
