import type { Metadata } from "next";
import { StartForm } from "@/features/auth";

export const metadata: Metadata = { title: "Set up" };
export default function Page() {
  return <StartForm />;
}
