import type { Metadata } from "next";
import { DriverPage } from "@/features/driver";

export const metadata: Metadata = { title: "Driver" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <DriverPage id={(await params).id} />;
}
