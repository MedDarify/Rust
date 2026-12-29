"use client";

import { Ellipsis, LogOut, Moon, Search, Settings, Sun, UserRound } from "lucide-react";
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
import { showFinder, useStoreDispatch } from "@/store";
import { api } from "@/store/api";
import { Bell } from "./bell";
import { Finder } from "./finder";
import { isHere, navFor, type NavItem } from "./nav";

const ROUND = "ring-focus grid size-9 shrink-0 place-items-center rounded-lg hover:bg-well aria-expanded:bg-well";

export function AppShell({ children }: { children: React.ReactNode }) {
  const dispatch = useStoreDispatch();
  const can = useCan();
  const items = navFor((a) => can(a));
  api.useLiveQuery();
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
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-lg bg-ink px-4 py-2 text-page focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to the page</a>
      <header data-shell className="sticky top-0 z-40 border-b bg-sheet">
        <div className="mx-auto flex h-14 max-w-[96rem] items-center gap-4 px-3 sm:px-6 lg:h-16">
          <Link href="/app" aria-label="Suture, overview" className="ring-focus flex shrink-0 items-center gap-2.5 rounded-lg pr-1 text-lg font-semibold tracking-tight"><LogoMark /><span className="lg:max-xl:hidden">Suture</span></Link>
          <nav aria-label="Pages" className="hidden min-w-0 flex-1 self-stretch lg:block xl:ml-4"><Bar items={items} /></nav>
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <button type="button" className={ROUND} aria-label="Find anything" title="Find (Ctrl or ⌘ K)" onClick={() => dispatch(showFinder(true))}><Search className="size-4.5" aria-hidden /></button>
            <Bell className={ROUND} />
            <Account />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[96rem] min-w-0 flex-1 px-3 pt-5 pb-28 outline-none sm:px-6 sm:pt-7 lg:pb-14">{children}</main>
      <nav aria-label="Pages" className="fixed inset-x-0 bottom-0 z-40 border-t bg-sheet pb-[env(safe-area-inset-bottom)] lg:hidden"><PhoneBar items={items} /></nav>
      <Finder items={items} />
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
      <DropdownMenuTrigger aria-label={`Your account, ${me.user.name}`} className="ring-focus ml-1.5 rounded-full"><PersonMark name={me.user.name.replace("Dr. ", "")} className="size-8.5" /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup><DropdownMenuLabel><span className="block text-sm font-medium text-ink">{me.user.name}</span>{ROLES[me.user.role as Role].name}, {me.organization.name}</DropdownMenuLabel></DropdownMenuGroup>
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

/** The names of the parts. A stitch slides under the one you open. */
function Bar({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <ul className="flex h-full items-stretch gap-0.5">
      {items.map((n) => {
        const on = isHere(path, n);
        return (
          <li key={n.name}>
            <Link href={n.href} aria-current={on ? "page" : undefined} className={cn("relative flex h-full items-center rounded-lg px-2.5 text-sm whitespace-nowrap outline-none focus-visible:bg-well xl:px-3", on ? "font-medium text-ink" : "text-soft hover:text-ink")}>
              {n.name}
              {on && <motion.span layoutId="here" transition={{ type: "spring", bounce: 0.15, duration: 0.45 }} className="stitch absolute inset-x-2.5 -bottom-[2px] h-[3px] text-green xl:inset-x-3" />}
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
  const look = (on: boolean) => cn("relative flex h-14 w-full flex-col items-center justify-center gap-1 text-[0.6875rem] outline-none focus-visible:bg-well", on ? "font-medium text-green" : "text-soft");
  const thread = <span aria-hidden className="stitch absolute inset-x-4 -top-[2px] h-[3px] text-green" />;
  return (
    <ul className="mx-auto flex max-w-lg [&>li]:min-w-0 [&>li]:flex-1">
      {first.map((n) => <li key={n.name}><Link href={n.href} aria-current={isHere(path, n) ? "page" : undefined} className={look(isHere(path, n))}>{isHere(path, n) && thread}<n.icon className="size-5" aria-hidden /><span className="max-w-full truncate px-0.5">{n.name}</span></Link></li>)}
      {rest.length > 0 && (
        <li>
          <DropdownMenu>
            <DropdownMenuTrigger className={look(more)}>{more && thread}<Ellipsis className="size-5" aria-hidden />More</DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-52">
              {rest.map((n) => <DropdownMenuItem key={n.name} className="gap-3 py-2.5" onClick={() => router.push(n.href)}><n.icon />{n.name}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      )}
    </ul>
  );
}
