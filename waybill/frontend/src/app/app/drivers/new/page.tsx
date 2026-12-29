import type { Metadata } from "next";
import { NewDriver } from "@/features/driver-form";

export const metadata: Metadata = { title: "Add a driver" };
export default function Page() {
  return <NewDriver />;
}
