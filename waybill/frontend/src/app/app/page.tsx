import type { Metadata } from "next";
import { Today } from "@/features/today";

export const metadata: Metadata = { title: "Today" };
export default function Page() {
  return <Today />;
}
