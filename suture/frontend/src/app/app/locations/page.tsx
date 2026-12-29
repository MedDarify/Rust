import type { Metadata } from "next";
import { Clinics } from "@/features/clinics";

export const metadata: Metadata = { title: "Clinics" };
export default function Page() {
  return <Clinics />;
}
