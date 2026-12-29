import type { Metadata } from "next";
import { SupplierPage } from "@/features/purchasing";

export const metadata: Metadata = { title: "Supplier" };

export default async function Page({ params }: PageProps<"/app/suppliers/[id]">) {
  const { id } = await params;
  return <SupplierPage id={id} />;
}
