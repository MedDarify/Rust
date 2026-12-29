import type { Metadata } from "next";
import { PatientPage } from "@/features/patient";

export const metadata: Metadata = { title: "Patient" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PatientPage id={(await params).id} />;
}
