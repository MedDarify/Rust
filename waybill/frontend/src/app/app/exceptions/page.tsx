import type { Metadata } from "next";
import { Exceptions } from "@/features/exceptions";

export const metadata: Metadata = { title: "Exceptions" };
export default function Page() {
  return <Exceptions />;
}
