import type { Metadata } from "next";
import { PurchasePage } from "@/features/purchasing";

export const metadata: Metadata = { title: "Purchase order" };

export default async function Page({ params }: PageProps<"/app/purchase-orders/[id]">) {
  const { id } = await params;
  return <PurchasePage id={id} />;
}
