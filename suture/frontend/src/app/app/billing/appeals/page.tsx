import type { Metadata } from "next";
import { Appeals } from "@/features/billing";

export const metadata: Metadata = { title: "Appeals" };
export default function Page() {
  return <Appeals />;
}
