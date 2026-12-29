import type { Metadata } from "next";
import { Patients } from "@/features/patients";

export const metadata: Metadata = { title: "Patients" };
export default function Page() {
  return <Patients />;
}
