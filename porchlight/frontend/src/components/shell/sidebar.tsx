"use client";

import { ExternalLink, LogOut, Menu, Moon, PhoneIncoming, Sun } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Badge } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useMe } from "@/lib/hooks";
import { show, useStoreDispatch } from "@/store";
import { Lights } from "./lights";
import { Logo } from "./logo";
import { isHere, MAIN, type Page } from "./nav";
import { useLeave, useNight, UserMenu } from "./user-menu";

function useBadge() {
  const me = useMe();
  return (p: Page) => (p.badge && me ? me[p.badge] : 0);
}

/** The menu on wide screens. */
export function Sidebar() {
  const path = usePathname();
  const badge = useBadge();
  const me = useMe();
  const dispatch = useStoreDispatch();
  return (
    <aside className="card quiet-scroll sticky top-4 hidden h-[calc(100dvh-2rem)] flex-col gap-4 overflow-y-auto p-4 lg:flex">
      <Link href="/app" className="ring-focus w-fit rounded-lg"><Logo on={!me?.shop.paused} /></Link>
      <nav aria-label="Main" className="grid gap-1">
        {MAIN.map((p) => {
          const here = isHere(path, p.href);
          return (
            <Link key={p.href} href={p.href} aria-current={here ? "page" : undefined} className={cn("ring-focus relative flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium", here ? "text-moss-ink" : "text-soft hover:bg-panel hover:text-ink")}>
              {here && <motion.span layoutId="here" transition={{ type: "spring", stiffness: 500, damping: 40 }} className="absolute inset-0 rounded-lg bg-moss-soft" />}
              <p.icon aria-hidden className="relative size-[1.125rem]" /><span className="relative">{p.name}</span><Badge n={badge(p)} className="relative ml-auto" />
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto grid gap-4">
        <div className="rounded-xl bg-panel p-2.5">
          <p className="text-sm font-semibold">See it work</p>
          <p className="mt-0.5 mb-2 text-xs text-soft">A pretend customer calls, and your team answers.</p>
          <Button variant="outline" size="sm" className="w-full" onClick={() => dispatch(show("practice"))}><PhoneIncoming />Let one call</Button>
        </div>
        <Lights />
        <UserMenu />
      </div>
    </aside>
  );
}

/** The menu on phones: four pages in reach of a thumb, and the rest behind the fifth. */
export function BottomMenu() {
  const path = usePathname();
  const badge = useBadge();
  const dispatch = useStoreDispatch();
  const [open, setOpen] = useState(false);
  const leave = useLeave();
  const { dark, turn } = useNight();
  const [first, rest] = [MAIN.slice(0, 4), MAIN.slice(4)];
  const inRest = rest.some((p) => isHere(path, p.href));
  const item = "ring-focus relative flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[0.6875rem] font-medium";
  const pill = <motion.span layoutId="here-below" transition={{ type: "spring", stiffness: 500, damping: 40 }} className="absolute inset-0 rounded-xl bg-moss-soft" />;
  const more = "ring-focus flex h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left font-medium hover:bg-panel [&_svg]:size-[1.125rem] [&_svg]:text-soft";
  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t bg-sheet px-2 pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex h-16 max-w-lg py-1.5">
          {first.map((p) => {
            const here = isHere(path, p.href);
            return <Link key={p.href} href={p.href} aria-current={here ? "page" : undefined} className={cn(item, here ? "text-moss-ink" : "text-soft")}>{here && pill}<span className="relative"><p.icon aria-hidden className="size-5" /><Badge n={badge(p)} className="absolute -top-2 left-3 h-4 min-w-4 text-[0.625rem]" /></span><span className="relative">{p.short ?? p.name}</span></Link>;
          })}
          <button type="button" onClick={() => setOpen(true)} className={cn(item, inRest ? "text-moss-ink" : "text-soft")}>{inRest && pill}<span className="relative"><Menu aria-hidden className="size-5" /><Badge n={rest.reduce((n, p) => n + badge(p), 0)} className="absolute -top-2 left-3 h-4 min-w-4 text-[0.625rem]" /></span><span className="relative">More</span></button>
        </div>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetTitle className="text-base font-semibold">More</SheetTitle>
          <SheetDescription className="sr-only">The other pages, and the switch for your team</SheetDescription>
          <Lights />
          <div className="grid">
            {rest.map((p) => <Link key={p.href} href={p.href} onClick={() => setOpen(false)} className={more}><p.icon aria-hidden />{p.name}<Badge n={badge(p)} className="ml-auto" /></Link>)}
            <button type="button" className={more} onClick={() => (setOpen(false), dispatch(show("practice")))}><PhoneIncoming aria-hidden />Let a pretend customer call</button>
            <Link href="/chat" target="_blank" className={more}><ExternalLink aria-hidden />What customers see</Link>
            <button type="button" className={more} onClick={turn}>{dark ? <Sun aria-hidden /> : <Moon aria-hidden />}{dark ? "Light colors" : "Dark colors"}</button>
            <button type="button" className={more} onClick={() => void leave()}><LogOut aria-hidden />Sign out</button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
