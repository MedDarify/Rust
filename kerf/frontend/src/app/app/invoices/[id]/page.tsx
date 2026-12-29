import type { Metadata } from "next";
import { InvoicePage } from "@/features/finance";

export const metadata: Metadata = { title: "Invoice" };

export default async function Page({ params }: PageProps<"/app/invoices/[id]">) {
  const { id } = await params;
  return <InvoicePage id={id} />;
}
