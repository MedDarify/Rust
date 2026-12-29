import { SessionGate } from "@/components/shell/session-gate";
import { BottomMenu, Sidebar } from "@/components/shell/sidebar";
import { Windows } from "@/components/shell/windows";

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionGate>
      <div className="mx-auto grid w-full max-w-[96rem] gap-4 p-4 pb-24 lg:grid-cols-[15rem_minmax(0,1fr)] lg:pb-4">
        <Sidebar />
        <main className="min-w-0">{children}</main>
      </div>
      <BottomMenu />
      <Windows />
    </SessionGate>
  );
}
