import type { Metadata } from "next";

import { EmployeePage } from "@/features/employees/EmployeePage";

export const metadata: Metadata = { title: "Person" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EmployeePage id={encodeURIComponent(id)} />;
}
