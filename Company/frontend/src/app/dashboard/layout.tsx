import type { Metadata } from "next";

import { AppHeader } from "@/components/dashboard/AppHeader";
import { Dock } from "@/components/dashboard/Dock";
import { SessionProvider } from "@/core/session";

export const metadata: Metadata = { title: "Overview" };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <a
        href="#content"
        className="fixed top-3 left-3 z-50 -translate-y-20 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:translate-y-0"
      >
        Skip to the page
      </a>
      <AppHeader />
      <main id="content" className="mx-auto w-full max-w-[88rem] px-4 pt-6 pb-32 sm:px-6 lg:pt-10 lg:pb-16">
        {children}
      </main>
      <Dock />
    </SessionProvider>
  );
}
