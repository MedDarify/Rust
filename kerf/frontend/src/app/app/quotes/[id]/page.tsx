import type { Metadata } from "next";
import { QuotePage } from "@/features/sales";

export const metadata: Metadata = { title: "Quote" };

export default async function Page({ params }: PageProps<"/app/quotes/[id]">) {
  const { id } = await params;
  return <QuotePage id={id} />;
}
