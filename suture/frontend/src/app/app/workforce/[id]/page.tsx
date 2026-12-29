import type { Metadata } from "next";
import { StaffFilePage } from "@/features/staff";

export const metadata: Metadata = { title: "Staff file" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <StaffFilePage id={(await params).id} />;
}
