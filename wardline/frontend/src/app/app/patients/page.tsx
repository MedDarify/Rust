import type { Metadata } from "next";
import { PatientsPage } from "@/features/patients";

export const metadata: Metadata = { title: "Patients" };

export default function Page() {
  return <PatientsPage />;
}
