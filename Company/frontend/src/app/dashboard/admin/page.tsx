import type { Metadata } from "next";

import { Allowed } from "@/components/shared/Allowed";
import { AdminPage } from "@/features/admin/AdminPage";

export const metadata: Metadata = { title: "Activity" };

export default function Page() {
  return (
    <Allowed needs="view_activity">
      <AdminPage />
    </Allowed>
  );
}
