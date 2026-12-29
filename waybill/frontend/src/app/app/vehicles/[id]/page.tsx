import type { Metadata } from "next";
import { VehiclePage } from "@/features/vehicle";

export const metadata: Metadata = { title: "Truck" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <VehiclePage id={(await params).id} />;
}
