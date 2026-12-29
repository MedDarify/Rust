"use client";

import { CalendarDays, ClipboardList, LayoutDashboard, Menu, Plus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { isCurrent } from "@/config/navigation";
import { useSession } from "@/core/session";
import { cn } from "@/lib/utils";
import { useMenu } from "./use-menu";

const slot =
  "flex h-13 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-signal";

/** The menu on phones and tablets, in reach of a thumb. */
export function Dock() {
  const pathname = usePathname();
  const { can } = useSession();
  const menu = useMenu();
  const [open, setOpen] = useState(false);
  const gives = can("assign_tasks");
  const pages = menu.flatMap((group) => group.items);
  const inDock = ["/dashboard", "/dashboard/tasks", "/dashboard/time-off"];
  const elsewhere = !inDock.some((href) => isCurrent(pathname, href));

  const link = (href: string, label: string, Icon: LucideIcon) =>
    pages.some((page) => page.href === href) && (
      <Link
        href={href}
        aria-current={isCurrent(pathname, href) ? "page" : undefined}
        className={cn(slot, isCurrent(pathname, href) ? "bg-white/14 text-signal" : "text-white/75")}
      >
        <Icon aria-hidden className="size-5" />
        {label}
      </Link>
    );

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md items-center gap-1 rounded-full bg-tile p-1.5 shadow-xl shadow-black/25 lg:hidden"
      >
        {link("/dashboard", "Overview", LayoutDashboard)}
        {link("/dashboard/tasks", "Tasks", ClipboardList)}
        <Link
          href={gives ? "/dashboard/tasks?new=1" : "/dashboard/time-off?new=1"}
          aria-label={gives ? "New task" : "Ask for time off"}
          className="grid size-13 shrink-0 place-items-center rounded-full bg-signal text-ink outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Plus aria-hidden className="size-6" />
        </Link>
        {link("/dashboard/time-off", "Time off", CalendarDays)}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(slot, elsewhere ? "bg-white/14 text-signal" : "text-white/75")}
        >
          <Menu aria-hidden className="size-5" />
          More
        </button>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85svh] gap-0 overflow-y-auto rounded-t-3xl pb-6">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl font-medium">All pages</SheetTitle>
            <SheetDescription className="sr-only">Every page you can open</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-5 px-4">
            {menu.map((group) => (
              <div key={group.label}>
                <p className="mb-2 text-sm text-muted-foreground">{group.label}</p>
                <ul className="grid grid-cols-2 gap-2">
                  {group.items.map(({ href, label, icon: Icon }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={isCurrent(pathname, href) ? "page" : undefined}
                        className={cn(
                          "flex h-12 items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium",
                          isCurrent(pathname, href) ? "bg-brand text-brand-foreground" : "bg-muted",
                        )}
                      >
                        <Icon aria-hidden className="size-4 shrink-0" />
                        <span className="truncate">{label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
