import type { Metadata } from "next";
import { Suspense } from "react";

import { LeavePage } from "@/features/leave/LeavePage";

export const metadata: Metadata = { title: "Time off" };

export default function Page() {
  return (
    <Suspense>
      <LeavePage />
    </Suspense>
  );
}
