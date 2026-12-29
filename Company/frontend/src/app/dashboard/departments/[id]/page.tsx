import type { Metadata } from "next";

import { DepartmentPage } from "@/features/departments/DepartmentPage";

export const metadata: Metadata = { title: "Department" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DepartmentPage id={encodeURIComponent(id)} />;
}
