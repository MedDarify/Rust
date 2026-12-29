import type { Metadata } from "next";
import { Dispatch } from "@/features/dispatch";

export const metadata: Metadata = { title: "Dispatch" };
export default function Page() {
  return <Dispatch />;
}
