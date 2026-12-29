import type { Metadata } from "next";
import { ShipmentPage } from "@/features/shipment";

export const metadata: Metadata = { title: "Shipment" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ShipmentPage id={(await params).id} />;
}
