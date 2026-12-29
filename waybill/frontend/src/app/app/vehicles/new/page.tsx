import type { Metadata } from "next";
import { NewVehicle } from "@/features/vehicle-form";

export const metadata: Metadata = { title: "Add a truck" };
export default function Page() {
  return <NewVehicle />;
}
