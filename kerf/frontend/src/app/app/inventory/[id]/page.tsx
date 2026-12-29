import type { Metadata } from "next";
import { ItemPage } from "@/features/inventory";

export const metadata: Metadata = { title: "Item" };

export default async function Page({ params }: PageProps<"/app/inventory/[id]">) {
  const { id } = await params;
  return <ItemPage id={id} />;
}
