"use client";

import { Ellipsis, Plus, Settings } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { LiquidGlass } from "@/components/glass/liquid";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useMe } from "@/lib/hooks";
import { LogoMark } from "./logo";
import { DOCK, isAt, PAGES, PHONE, type Place } from "./nav";

const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;

function DockLink({ place, on, count }: { place: Place; on: boolean; count?: number }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link href={place.href} aria-current={on ? "page" : undefined} className={cn("ring-focus relative grid size-11 place-items-center rounded-full", on ? "text-brand-on" : "text-soft transition-colors hover:text-ink")}>
            {on && <motion.span layoutId="dock" transition={SPRING} className="absolute inset-0 rounded-full bg-brand" />}
            <motion.span whileHover={{ scale: 1.14 }} transition={SPRING} className="relative"><place.icon className="size-5" strokeWidth={1.8} /></motion.span>
            <span className="sr-only">{place.name}{count ? `, ${count} waiting` : ""}</span>
            {!!count && <span aria-hidden className="figure absolute -top-0.5 -right-0.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-[#c9501f] px-1 text-[0.6875rem] font-semibold text-white">{count}</span>}
          </Link>
        }
      />
      <TooltipContent side="right" sideOffset={10}>{place.name}</TooltipContent>
    </Tooltip>
  );
}

/** The dock on wide screens. */
export function Dock() {
  const path = usePathname();
  const me = useMe();
  const settings = path.startsWith("/app/settings") || path.startsWith("/app/usage");
  return (
    <nav aria-label="Main" className="fixed inset-y-0 left-0 z-30 hidden w-[5.25rem] flex-col items-center justify-between py-5 lg:flex">
      <Link href="/app" aria-label="Gloam, first page" className="ring-focus rounded-full"><LogoMark className="size-9" /></Link>
      <motion.div initial={{ x: -24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ ...SPRING, delay: 0.05 }} className="grid justify-items-center gap-3">
        <Tooltip>
          <TooltipTrigger render={<Link href="/app/chats" className="ring-focus grid size-11 place-items-center rounded-full bg-brand text-brand-on shadow-lg transition-transform hover:rotate-90"><Plus className="size-5" /><span className="sr-only">New chat</span></Link>} />
          <TooltipContent side="right" sideOffset={10}>New chat</TooltipContent>
        </Tooltip>
        <LiquidGlass className="grid gap-1 p-1.5">{DOCK.map((p) => <DockLink key={p.href} place={p} on={isAt(path, p)} count={p.href === "/app/agents" ? me?.waiting : undefined} />)}</LiquidGlass>
      </motion.div>
      <LiquidGlass className="p-1.5"><DockLink place={{ href: "/app/settings", name: "Settings", icon: Settings }} on={settings} /></LiquidGlass>
    </nav>
  );
}

/** The bar at the bottom of a phone. The rest is behind "More". */
export function PhoneBar() {
  const path = usePathname();
  const me = useMe();
  const [more, setMore] = useState(false);
  const rest = PAGES.filter((p) => !PHONE.includes(p));
  const cell = "ring-focus relative grid h-12 flex-1 place-items-center rounded-full text-[0.6875rem] leading-none";
  return (
    <nav aria-label="Main" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 lg:hidden">
      <LiquidGlass className="flex p-1">
        {PHONE.map((p) => {
          const on = isAt(path, p) && !(p.href === "/app/library" && !path.startsWith("/app/library"));
          return (
            <Link key={p.href} href={p.href} aria-current={on ? "page" : undefined} className={cn(cell, on ? "text-brand-on" : "text-soft")}>
              {on && <motion.span layoutId="phone" transition={SPRING} className="absolute inset-0 rounded-full bg-brand" />}
              <span className="relative grid justify-items-center gap-1"><p.icon className="size-[1.125rem]" aria-hidden />{p.name}</span>
            </Link>
          );
        })}
        <Sheet open={more} onOpenChange={setMore}>
          <SheetTrigger className={cn(cell, "text-soft")}>
            <span className="grid justify-items-center gap-1"><Ellipsis className="size-[1.125rem]" aria-hidden />More</span>
            {!!me?.waiting && <span className="absolute top-1.5 right-[calc(50%-1rem)] size-2 rounded-full bg-[#c9501f]"><span className="sr-only">Something waits for you</span></span>}
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-3xl p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <SheetTitle className="px-1 pt-1 text-base">Everything else</SheetTitle>
            <div className="grid grid-cols-2 gap-2">
              {rest.map((p) => (
                <Link key={p.href} href={p.href} onClick={() => setMore(false)} className="ring-focus flex h-14 items-center gap-3 rounded-xl bg-well px-4 font-medium">
                  <p.icon className="size-[1.125rem] text-soft" aria-hidden />{p.name}
                  {p.href === "/app/agents" && !!me?.waiting && <span className="figure ml-auto rounded-full bg-warn-soft px-2 py-0.5 text-xs text-warn-ink">{me.waiting}</span>}
                </Link>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      </LiquidGlass>
    </nav>
  );
}
