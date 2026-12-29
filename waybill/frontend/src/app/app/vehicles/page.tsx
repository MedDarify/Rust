import type { Metadata } from "next";
import { Vehicles } from "@/features/vehicles";

export const metadata: Metadata = { title: "Vehicles" };
export default function Page() {
  return <Vehicles />;
}
