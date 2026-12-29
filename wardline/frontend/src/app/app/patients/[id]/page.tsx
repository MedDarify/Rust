import type { Metadata } from "next";
import { PatientView } from "@/features/patient";

export const metadata: Metadata = { title: "Patient" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PatientView id={(await params).id} />;
}
