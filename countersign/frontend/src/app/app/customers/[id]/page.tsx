import type { Metadata } from "next";
import { CustomerPage } from "@/features/customer";

export const metadata: Metadata = { title: "Customer" };

export default function Page() {
  return <CustomerPage />;
}
