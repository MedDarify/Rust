import type { Metadata } from "next";
import { ExceptionPage } from "@/features/exception";

export const metadata: Metadata = { title: "Exception" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ExceptionPage id={(await params).id} />;
}
