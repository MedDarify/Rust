import type { Metadata } from "next";
import { NewCustomer } from "@/features/customer-form";

export const metadata: Metadata = { title: "Add a customer" };
export default function Page() {
  return <NewCustomer />;
}
