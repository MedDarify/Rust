import type { Metadata } from "next";

import { Allowed } from "@/components/shared/Allowed";
import { CompaniesPage } from "@/features/companies/CompaniesPage";

export const metadata: Metadata = { title: "Companies" };

export default function Page() {
  return (
    <Allowed superOnly>
      <CompaniesPage />
    </Allowed>
  );
}
