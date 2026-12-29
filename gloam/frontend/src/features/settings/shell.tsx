"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { PageHead } from "@/components/shared/bits";
import { useAdmin } from "@/lib/hooks";

const TABS = [["", "You"], ["/look", "Look"], ["/answers", "Answers"], ["/memory", "Memory"], ["/people", "People"], ["/workspace", "Workspace"], ["/log", "Log"]] as const;
const ONLY_ADMIN = new Set(["/log"]);

/** On a phone the open page can be outside the row of names. */
const show = (el: HTMLElement | null) => {
  if (el?.parentElement) el.parentElement.scrollLeft = el.offsetLeft - el.parentElement.offsetLeft - 40;
};

export function SettingsShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const admin = useAdmin();
  return (
    <>
      <PageHead title="Settings" />
      <div className="grid gap-5 lg:grid-cols-[11rem_minmax(0,46rem)] lg:gap-10">
        <nav aria-label="Settings" className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:sticky lg:top-24 lg:grid lg:self-start">
          {TABS.filter(([key]) => admin || !ONLY_ADMIN.has(key)).map(([key, name]) => {
            const href = `/app/settings${key}`;
            const on = path === href;
            return <Link key={key} ref={on ? show : undefined} href={href} aria-current={on ? "page" : undefined} className={cn("ring-focus relative shrink-0 rounded-full px-4 py-2 text-[0.9375rem]", on ? "font-medium" : "text-soft hover:text-ink")}>{on && <motion.span layoutId="settings-tab" transition={{ type: "spring", stiffness: 420, damping: 36 }} className="glass-strong absolute inset-0 rounded-full" />}<span className="relative">{name}</span></Link>;
          })}
        </nav>
        <motion.div key={path} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }} className="grid min-w-0 content-start gap-4">{children}</motion.div>
      </div>
    </>
  );
}
