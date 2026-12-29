import type { Metadata } from "next";
import { NewShipment } from "@/features/new-shipment";

export const metadata: Metadata = { title: "New shipment" };
export default function Page() {
  return <NewShipment />;
}
