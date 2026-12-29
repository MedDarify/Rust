import type { Metadata } from "next";
import { WorkOrderPage } from "@/features/work-order";

export const metadata: Metadata = { title: "Work order" };

export default async function Page({ params }: PageProps<"/app/work-orders/[id]">) {
  const { id } = await params;
  return <WorkOrderPage id={id} />;
}
