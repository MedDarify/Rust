import type { Metadata } from "next";
import { LoadPage } from "@/features/waitlist";

export const metadata: Metadata = { title: "Next two weeks" };
export default function Page() {
  return <LoadPage />;
}
