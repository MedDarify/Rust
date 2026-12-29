import type { Metadata } from "next";
import { Suspense } from "react";
import { GlassFilter } from "@/components/glass/liquid";
import { SessionGate } from "@/components/shell/session-gate";

export const metadata: Metadata = { robots: { index: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <GlassFilter />
      <Suspense><SessionGate>{children}</SessionGate></Suspense>
    </>
  );
}
