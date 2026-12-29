import type { Metadata } from "next";
import { Drivers } from "@/features/drivers";

export const metadata: Metadata = { title: "Drivers" };
export default function Page() {
  return <Drivers />;
}
