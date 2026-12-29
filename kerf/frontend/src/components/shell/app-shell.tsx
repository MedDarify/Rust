"use client";

import { Ellipsis, LogOut, Moon, Search, Settings, Sparkles, Sun, UserRound } from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { cn } from "cn";
import { LogoMark } from "@/components/art/logo";
import { PersonMark } from "@/components/shared/bits";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { act } from "@/lib/act";
import { useCan } from "@/lib/hooks";
import { ROLES } from "@/lib/names";
import type { Role } from "@/lib/types";
import { showAsk, showFinder, useStoreDispatch } from "@/store";
import { api } from "@/store/api";
import { AskPanel } from "./ask-panel";
import { Bell } from "./bell";
import { Finder } from "./finder";
import { isHere, navFor, type NavItem } from "./nav";

const ROUND = "ring-focus grid size-10 shrink-0 place-items-center rounded-full hover:bg-sheet aria-expanded:bg-sheet";

export function AppShell({ children }: { children: React.ReactNode }) {
  const dispatch = useStoreDispatch();
  const can = useCan();
  const items = navFor((a) => can(a));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        dispatch(showFinder(true));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dispatch]);
  return (
    <div className="mx-auto flex min-h-dvh max-w-[98rem] flex-col px-3 sm:px-6 lg:px-8">
      <a href="#main" className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-page focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to the page</a>
      <header className="flex items-center justify-between gap-3 py-3 sm:py-4">
        <Link href="/app" aria-label="Kerf, home" className="ring-focus flex shrink-0 items-center gap-2.5 rounded-full pr-2 text-lg font-semibold tracking-tight"><LogoMark className="size-9" /><span className="lg:max-xl:hidden">Kerf</span></Link>
        <nav aria-label="Pages" className="hidden min-w-0 lg:block"><Bar items={items} /></nav>
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" className={ROUND} aria-label="Find anything" title="Find (Ctrl or ⌘ K)" onClick={() => dispatch(showFinder(true))}><Search className="size-4.5" aria-hidden /></button>
          {can("agents") && <button type="button" className={ROUND} aria-label="Ask Kerf" title="Ask" onClick={() => dispatch(showAsk(true))}><Sparkles className="size-4.5" aria-hidden /></button>}
          <Bell className={ROUND} />
          <Account />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 pt-2 pb-28 outline-none lg:pb-12">{children}</main>
      <nav aria-label="Pages" className="fixed inset-x-3 bottom-3 z-40 lg:hidden"><PhoneBar items={items} /></nav>
      <Finder items={items} />
      {can("agents") && <AskPanel />}
    </div>
  );
}

function Account() {
  const { data: me } = api.useMeQuery();
  const [logout] = api.useLogoutMutation();
  const { resolvedTheme, setTheme } = useTheme();
  const dispatch = useStoreDispatch();
  const router = useRouter();
  const can = useCan();
  if (!me) return null;
  const dark = resolvedTheme === "dark";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Your account, ${me.user.name}`} className="ring-focus ml-1 flex items-center gap-2.5 rounded-full text-left xl:pr-2">
        <PersonMark name={me.user.name} className="size-9" />
        <span className="hidden text-sm font-medium xl:block">{me.user.name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup><DropdownMenuLabel><span className="block text-sm font-medium text-ink">{me.user.name}</span>{ROLES[me.user.role as Role].name}, {me.company.name}</DropdownMenuLabel></DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/app/settings/account")}><UserRound />Your account</DropdownMenuItem>
        {can("admin") && <DropdownMenuItem onClick={() => router.push("/app/settings/people")}><Settings />Settings</DropdownMenuItem>}
        <DropdownMenuItem closeOnClick={false} onClick={() => setTheme(dark ? "light" : "dark")}>{dark ? <Sun /> : <Moon />}{dark ? "Light colors" : "Dark colors"}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={async () => { if (await act(logout())) { dispatch(api.util.resetApiState()); router.replace("/login"); } }}><LogOut />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The white bar. The black pill slides to the part you open. */
function Bar({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <ul className="lift flex items-center rounded-full bg-sheet p-1">
      {items.map((n) => {
        const on = isHere(path, n);
        return (
          <li key={n.name}>
            <Link href={n.href} aria-current={on ? "page" : undefined} className={cn("relative flex h-9 items-center gap-2 rounded-full px-3 text-sm whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring xl:px-3.5", on ? "font-medium text-white" : "text-soft hover:text-ink")}>
              {on && <motion.span layoutId="here" transition={{ type: "spring", bounce: 0.18, duration: 0.45 }} className="absolute inset-0 rounded-full bg-bar dark:bg-[#3a3a33]" />}
              {on && <n.icon className="relative size-4 shrink-0 text-lime" aria-hidden />}<span className="relative">{n.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function PhoneBar({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const router = useRouter();
  const first = items.slice(0, items.length > 5 ? 4 : 5);
  const rest = items.slice(first.length);
  const more = rest.some((n) => isHere(path, n));
  const look = (on: boolean) => cn("flex h-13 w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-[0.6875rem] outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "bg-white/12 font-medium text-white [&_svg]:text-lime" : "text-bar-ink");
  return (
    <ul className="mx-auto flex max-w-md gap-0.5 rounded-3xl bg-bar p-1.5 shadow-xl shadow-black/20 [&>li]:min-w-0 [&>li]:flex-1">
      {first.map((n) => <li key={n.name}><Link href={n.href} aria-current={isHere(path, n) ? "page" : undefined} className={look(isHere(path, n))}><n.icon className="size-4.5" aria-hidden /><span className="max-w-full truncate">{n.name}</span></Link></li>)}
      {rest.length > 0 && (
        <li>
          <DropdownMenu>
            <DropdownMenuTrigger className={look(more)}><Ellipsis className="size-4.5" aria-hidden />More</DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={12} className="w-56 rounded-2xl p-1.5">
              {rest.map((n) => <DropdownMenuItem key={n.name} className="gap-3 rounded-xl p-2" onClick={() => router.push(n.href)}><span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full", isHere(path, n) ? "bg-lime text-[#1b1b17]" : "bg-well")}><n.icon className="size-4" /></span><span className="font-medium">{n.name}</span></DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      )}
    </ul>
  );
}
