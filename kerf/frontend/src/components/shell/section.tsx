"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { PageHead } from "@/components/shared/bits";
import { useCan } from "@/lib/hooks";
import { NAV } from "./nav";

/** The head of a list page: the name of the part, its buttons, and its tabs. */
export function Section({ part, note, action, children }: { part: string; note?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const can = useCan();
  const tabs = (NAV.find((n) => n.name === part)?.tabs ?? []).filter((t) => can(t.area));
  return (
    <>
      <PageHead title={part} note={note}>{action}</PageHead>
      {tabs.length > 1 && (
        <nav aria-label={part} className="mb-5 overflow-x-auto border-b [scrollbar-width:none]">
          <ul className="flex gap-6">
            {tabs.map((t) => <li key={t.href}><Link href={t.href} aria-current={path === t.href ? "page" : undefined} className={cn("-mb-px flex h-10 items-center rounded-t-sm border-b-2 text-sm whitespace-nowrap outline-none focus-visible:bg-well", path === t.href ? "border-ink font-medium" : "border-transparent text-soft hover:text-ink")}>{t.name}</Link></li>)}
          </ul>
        </nav>
      )}
      {children}
    </>
  );
}
