import type { Metadata } from "next";
import { OrderDetail } from "@/features/sales";

export const metadata: Metadata = { title: "Order" };

export default async function Page({ params }: PageProps<"/app/orders/[id]">) {
  const { id } = await params;
  return <OrderDetail id={id} />;
}
