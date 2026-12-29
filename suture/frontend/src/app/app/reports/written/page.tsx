import type { Metadata } from "next";
import { Written } from "@/features/reports";

export const metadata: Metadata = { title: "Written reports" };
export default function Page() {
  return <Written />;
}
