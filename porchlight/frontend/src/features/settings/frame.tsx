"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { Blocks, PageHead } from "@/components/shared/bits";

const PAGES = [["/app/settings", "Shop"], ["/app/settings/people", "People"], ["/app/settings/alerts", "Alerts"], ["/app/settings/plan", "Plan"], ["/app/settings/me", "My account"], ["/app/settings/scenes", "Behind the scenes"]];
export function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <Blocks>
      <PageHead title="Settings" note="Your shop, your people, and what happens behind the scenes." />
      <nav aria-label="Settings" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl bg-well p-0.5 [scrollbar-width:none]">
        {PAGES.map(([href, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={cn("inline-flex h-8 shrink-0 items-center rounded-[0.625rem] px-3 text-[0.8125rem] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset", path === href ? "bg-sheet text-ink shadow-sm dark:bg-white/14" : "text-soft hover:text-ink")}>{name}</Link>)}
      </nav>
      {children}
    </Blocks>
  );
}
