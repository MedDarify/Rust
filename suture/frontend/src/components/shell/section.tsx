"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { PageHead } from "@/components/shared/bits";
import { NAV } from "./nav";

/** The head of a list page: tabs, what the page found out in one sentence, and its buttons. */
export function Section({ part, title, note, action, children }: { part: string; title: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const tabs = NAV.find((n) => n.name === part)?.tabs ?? [];
  return (
    <>
      {tabs.length > 1 && (
        <nav aria-label={part} className="mb-5 overflow-x-auto [scrollbar-width:none]">
          <ul className="flex gap-1">
            {tabs.map((t) => <li key={t.href} ref={path === t.href ? (el) => { const bar = el?.closest("nav"); if (el && bar) bar.scrollLeft = el.offsetLeft - bar.offsetLeft - (bar.clientWidth - el.clientWidth) / 2; } : undefined}><Link href={t.href} aria-current={path === t.href ? "page" : undefined} className={cn("ring-focus flex h-8 items-center rounded-lg px-3 text-sm whitespace-nowrap", path === t.href ? "bg-mint font-medium text-ink" : "text-soft hover:bg-well hover:text-ink")}>{t.name}</Link></li>)}
          </ul>
        </nav>
      )}
      <PageHead title={title} note={note}>{action}</PageHead>
      {children}
    </>
  );
}
