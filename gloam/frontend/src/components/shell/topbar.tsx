"use client";

import { Bell, BellRing, Check, CircleAlert, LogOut, Monitor, Moon, Search, Sun, UserPlus, Zap } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { PersonMark } from "@/components/shared/bits";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { NoticeView } from "@/gen/views";
import { act } from "@/lib/act";
import { count, short } from "@/lib/format";
import { useMe } from "@/lib/hooks";
import { ago, shortDate } from "@/lib/time";
import { showFinder, useStoreDispatch } from "@/store";
import { api } from "@/store/api";
import { LogoMark } from "./logo";

const PILL = "glass-strong ring-focus h-10 rounded-full transition-transform hover:scale-[1.03]";
const ICONS: Record<NoticeView["kind"], { icon: typeof Bell; className: string }> = {
  ASK: { icon: BellRing, className: "bg-warn-soft text-warn-ink" },
  DONE: { icon: Check, className: "bg-good-soft text-good" },
  FAILED: { icon: CircleAlert, className: "bg-bad-soft text-bad-ink" },
  PEOPLE: { icon: UserPlus, className: "bg-tint text-brand-ink" },
  CREDITS: { icon: Zap, className: "bg-warn-soft text-warn-ink" },
};

function Notices() {
  const [open, setOpen] = useState(false);
  const { data = [], refetch } = api.useNoticesQuery(undefined, { pollingInterval: open ? 0 : 30_000, skipPollingIfUnfocused: true });
  const [seen] = api.useSeenMutation();
  const fresh = data.filter((n) => n.fresh).length;
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        // What was new stays marked while the list is open, and is old the next time.
        if (o && fresh) void act(seen());
        if (!o) void refetch();
      }}
    >
      <PopoverTrigger className={cn(PILL, "relative grid w-10 place-items-center")}>
        <Bell className="size-[1.125rem]" strokeWidth={1.8} aria-hidden />
        <span className="sr-only">News{fresh ? `, ${fresh} new` : ""}</span>
        {fresh > 0 && <span aria-hidden className="absolute top-2 right-2 size-2 rounded-full bg-[#c9501f] ring-2 ring-[var(--sheet)]" />}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 rounded-2xl p-1.5">
        <PopoverTitle className="px-3 pt-2 pb-2 text-sm font-medium">News</PopoverTitle>
        <ul className="max-h-[60dvh] overflow-y-auto">
          {data.map((n) => {
            const { icon: Icon, className } = ICONS[n.kind];
            return (
              <li key={n.id}>
                <Link href={n.href} onClick={() => setOpen(false)} className="ring-focus flex gap-3 rounded-xl px-3 py-2.5 hover:bg-well">
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", className)}><Icon className="size-4" aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span className="font-medium">{n.title}</span>{n.fresh && <span className="size-1.5 shrink-0 self-center rounded-full bg-[#c9501f]"><span className="sr-only">new</span></span>}<span className="ml-auto shrink-0 text-xs text-soft">{ago(n.at)}</span></span><span className="mt-0.5 block text-[0.8125rem] text-soft">{n.detail}</span></span>
                </Link>
              </li>
            );
          })}
          {!data.length && <li className="px-3 pt-4 pb-6 text-center text-soft">No news. Agents write here when they need you.</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function Account() {
  const me = useMe();
  const { theme, setTheme } = useTheme();
  const [logout] = api.useLogoutMutation();
  const dispatch = useStoreDispatch();
  const router = useRouter();
  if (!me) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="ring-focus rounded-full transition-transform hover:scale-105"><PersonMark name={me.user.name} className="size-10 border-2 border-[var(--glass-edge)]" /><span className="sr-only">Your account</span></DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} className="w-60 rounded-2xl p-1.5">
        <DropdownMenuGroup><DropdownMenuLabel className="px-2.5 py-2"><span className="block truncate text-sm font-medium text-ink">{me.user.name}</span><span className="block truncate text-xs font-normal text-soft">{me.workspace.name}</span></DropdownMenuLabel></DropdownMenuGroup>
        <DropdownMenuItem render={<Link href="/app/settings" />}>Settings</DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/app/usage" />}>Usage and plans</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(String(v))}>
          <DropdownMenuLabel className="px-2.5 text-xs text-soft">Colours</DropdownMenuLabel>
          {([["light", "Light", Sun], ["dark", "Dark", Moon], ["system", "Like this device", Monitor]] as const).map(([v, name, Icon]) => <DropdownMenuRadioItem key={v} value={v}><Icon />{name}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={async () => {
            if (!(await act(logout()))) return;
            dispatch(api.util.resetApiState());
            router.replace("/login");
          }}
        >
          <LogOut />Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The round buttons at the top right of every page. */
export function Topbar() {
  const me = useMe();
  const dispatch = useStoreDispatch();
  const left = me ? Math.max(0, me.credits.limit - me.credits.used) : 0;
  return (
    <div data-no-print className="pointer-events-none sticky top-0 z-20 flex h-16 items-center justify-between gap-3 px-3 sm:px-6 lg:absolute lg:inset-x-0 lg:top-3 lg:justify-end lg:px-7">
      <Link href="/app" aria-label="Gloam, first page" className="ring-focus pointer-events-auto rounded-full lg:hidden"><LogoMark className="size-8" /></Link>
      <div className="pointer-events-auto flex items-center gap-2">
        <button type="button" onClick={() => dispatch(showFinder(true))} className={cn(PILL, "flex w-10 items-center justify-center gap-2 xl:w-auto xl:px-4")}>
          <Search className="size-[1.0625rem]" strokeWidth={1.9} aria-hidden /><span className="sr-only xl:not-sr-only xl:text-sm xl:text-soft">Find</span><kbd className="hidden font-sans text-xs text-soft xl:inline">⌘K</kbd>
        </button>
        {me && (
          <Link href="/app/usage" title={`${count(left)} of ${count(me.credits.limit)} credits left until ${shortDate(me.credits.resetsAt)}`} className={cn(PILL, "flex items-center gap-1.5 px-3.5 text-sm font-medium")}>
            <Zap className={cn("size-4", left < me.credits.limit * 0.1 ? "text-bad-ink" : "text-[#d98a1f]")} fill="currentColor" aria-hidden /><span className="figure">{short(left)}</span><span className="sr-only">credits left</span>
          </Link>
        )}
        <Notices />
        <Account />
      </div>
    </div>
  );
}
