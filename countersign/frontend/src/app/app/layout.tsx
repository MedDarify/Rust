import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { SessionGate } from "@/components/shell/session-gate";

export const metadata: Metadata = { title: { default: "Home", template: "%s | Countersign" }, robots: { index: false } };

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <SessionGate>
      <AppShell>{children}</AppShell>
    </SessionGate>
  );
}
