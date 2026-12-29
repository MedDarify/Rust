import type { Metadata } from "next";
import { OrderPage } from "@/features/order";

export const metadata: Metadata = { title: "Order" };

export default function Page() {
  return <OrderPage />;
}
