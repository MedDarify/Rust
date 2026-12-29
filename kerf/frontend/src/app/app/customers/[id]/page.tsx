import type { Metadata } from "next";
import { CustomerPage } from "@/features/sales";

export const metadata: Metadata = { title: "Customer" };

export default async function Page({ params }: PageProps<"/app/customers/[id]">) {
  const { id } = await params;
  return <CustomerPage id={id} />;
}
