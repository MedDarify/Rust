import type { Metadata } from "next";

import { Allowed } from "@/components/shared/Allowed";
import { PayrollPage } from "@/features/payroll/PayrollPage";

export const metadata: Metadata = { title: "Payroll" };

export default function Page() {
  return (
    <Allowed needs="manage_salaries">
      <PayrollPage />
    </Allowed>
  );
}
