import type { Metadata } from "next";

import { DepartmentsPage } from "@/features/departments/DepartmentsPage";

export const metadata: Metadata = { title: "Departments" };

export default function Page() {
  return <DepartmentsPage />;
}
