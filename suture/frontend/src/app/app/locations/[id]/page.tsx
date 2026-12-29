import type { Metadata } from "next";
import { ClinicPage } from "@/features/clinics";

export const metadata: Metadata = { title: "Clinic" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ClinicPage id={(await params).id} />;
}
