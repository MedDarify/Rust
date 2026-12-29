import type { Metadata } from "next";
import { Suspense } from "react";

import { EmployeesPage } from "@/features/employees/EmployeesPage";

export const metadata: Metadata = { title: "People" };

export default function Page() {
  return (
    <Suspense>
      <EmployeesPage />
    </Suspense>
  );
}
