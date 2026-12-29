import { SessionGate } from "@/components/shell/session-gate";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SessionGate setup>{children}</SessionGate>;
}
