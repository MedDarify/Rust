"use client";

import { Ellipsis, LogOut, Moon, Settings, Sun, UserRound } from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { cn } from "cn";
import { LogoMark, Orb } from "@/components/art/logo";
import { PersonMark } from "@/components/shared/bits";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { act } from "@/lib/act";
import { ROLES } from "@/lib/names";
import type { Badges, Role } from "@/lib/types";
import { showDrawer, showFinder, useStoreDispatch } from "@/store";
import { api } from "@/store/api";
import { Drawer } from "./drawer";
import { Finder } from "./finder";
import { useLive } from "./live";
import { isHere, NAV, type NavItem, PAGES, SETTINGS } from "./nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const dispatch = useStoreDispatch();
  const { data: badges } = api.useBadgesQuery();
  useLive();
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
    <div className="flex min-h-dvh flex-col lg:p-3">
      <a href="#main" className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-sheet focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to the page</a>
      <div className="flex flex-1 bg-frame lg:rounded-[1.875rem] lg:border-[3px] lg:border-sheet lg:shadow-[0_30px_80px_-50px_rgb(0_0_0/0.35)]">
        <Rail badges={badges} />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 bg-sheet px-4 pt-4 pb-28 outline-none sm:px-6 lg:rounded-[1.625rem] lg:px-8 lg:pt-7 lg:pb-10">{children}</main>
      </div>
      <nav aria-label="Pages" className="fixed inset-x-0 bottom-0 z-40 border-t bg-frame pb-[env(safe-area-inset-bottom)] lg:hidden"><PhoneBar badges={badges} /></nav>
      <Finder />
      <Drawer />
    </div>
  );
}

const DOT = { bad: "bg-[#c93a26] text-white", dark: "bg-ink text-sheet", brand: "bg-brand text-white" };
function Count({ n, tone }: { n: number; tone: keyof typeof DOT }) {
  return <span aria-hidden className={cn("figure absolute top-0 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[0.6875rem] font-medium ring-2 ring-frame", DOT[tone])}>{n > 99 ? "99" : n}</span>;
}
const says = (n: NavItem, count: number) => (n.badge && count ? `${n.name}, ${count} ${n.badge.says}` : n.name);

function RailLink({ item: n, badges }: { item: NavItem; badges?: Badges }) {
  const on = isHere(usePathname(), n);
  const count = n.badge ? (badges?.[n.badge.of] ?? 0) : 0;
  return (
    <li>
      <Tooltip>
        <TooltipTrigger render={<Link href={n.href} aria-label={says(n, count)} aria-current={on ? "page" : undefined} />} className={cn("ring-focus relative grid size-11 place-items-center rounded-2xl [@media(max-height:60rem)]:size-10", on ? "text-brand dark:text-brand-ink" : "text-soft hover:text-ink")}>
          {on && <motion.span layoutId="rail" transition={{ type: "spring", bounce: 0.18, duration: 0.4 }} className="absolute inset-0 rounded-2xl bg-sheet shadow-sm" />}
          <n.icon className={cn("relative size-[1.1875rem]", on && "fill-current/15")} aria-hidden />
          {n.badge && count > 0 && <Count n={count} tone={n.badge.tone} />}
        </TooltipTrigger>
        <TooltipContent side="right">{says(n, count)}</TooltipContent>
      </Tooltip>
    </li>
  );
}

function Rail({ badges }: { badges?: Badges }) {
  const dispatch = useStoreDispatch();
  return (
    <aside className="sticky top-3 hidden h-[calc(100dvh-1.875rem)] w-[4.5rem] shrink-0 flex-col items-center py-4 lg:flex">
      <Link href="/app" aria-label="Waybill, today" className="ring-focus rounded-xl"><LogoMark className="size-10" /></Link>
      <nav aria-label="Pages" className="mt-3 flex min-h-0 flex-1 flex-col items-center overflow-y-auto [scrollbar-width:none]">
        {NAV.map((group, i) => <ul key={i} className="grid gap-0.5 border-t border-line py-2.5 first:border-0">{group.map((n) => <RailLink key={n.href} item={n} badges={badges} />)}</ul>)}
        <ul className="mt-auto grid pt-2"><RailLink item={SETTINGS} /></ul>
      </nav>
      <div className="mt-1.5 grid justify-items-center gap-3">
        <Tooltip>
          <TooltipTrigger onClick={() => dispatch(showDrawer("asks"))} aria-label="What the agents ask" className="ring-focus rounded-full bg-sheet p-1"><Orb live /></TooltipTrigger>
          <TooltipContent side="right">What the agents ask</TooltipContent>
        </Tooltip>
        <Account />
      </div>
    </aside>
  );
}

function Account({ children }: { children?: React.ReactNode }) {
  const { data: me } = api.useMeQuery();
  const [logout] = api.useLogoutMutation();
  const { resolvedTheme, setTheme } = useTheme();
  const dispatch = useStoreDispatch();
  const router = useRouter();
  if (!me) return null;
  const dark = resolvedTheme === "dark";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Your account, ${me.user.name}`} className="ring-focus rounded-full">{children ?? <PersonMark name={me.user.name} className="size-9" />}</DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" sideOffset={10} className="w-60">
        <DropdownMenuGroup><DropdownMenuLabel><span className="block text-sm font-medium text-ink">{me.user.name}</span>{ROLES[me.user.role as Role].name}, {me.company.name}</DropdownMenuLabel></DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/app/settings/account")}><UserRound />Your account</DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/app/settings")}><Settings />Settings</DropdownMenuItem>
        <DropdownMenuItem closeOnClick={false} onClick={() => setTheme(dark ? "light" : "dark")}>{dark ? <Sun /> : <Moon />}{dark ? "Light colors" : "Dark colors"}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={async () => { if (await act(logout())) { dispatch(api.util.resetApiState()); router.replace("/login"); } }}><LogOut />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PhoneBar({ badges }: { badges?: Badges }) {
  const path = usePathname();
  const router = useRouter();
  const first = [PAGES[0], PAGES[1], PAGES[3], PAGES[5]];
  const rest = PAGES.filter((n) => !first.includes(n));
  const more = rest.some((n) => isHere(path, n));
  const look = (on: boolean) => cn("flex h-15 w-full flex-col items-center justify-center gap-1 text-[0.6875rem] outline-none focus-visible:bg-well", on ? "font-medium text-brand dark:text-brand-ink" : "text-soft");
  const countOf = (n: NavItem) => (n.badge ? (badges?.[n.badge.of] ?? 0) : 0);
  return (
    <ul className="mx-auto flex max-w-lg [&>li]:min-w-0 [&>li]:flex-1">
      {first.map((n) => (
        <li key={n.href}>
          <Link href={n.href} aria-label={says(n, countOf(n))} aria-current={isHere(path, n) ? "page" : undefined} className={look(isHere(path, n))}>
            <span className="relative"><n.icon className="size-5" aria-hidden />{n.badge && countOf(n) > 0 && <span className="absolute -top-2 -right-3 size-4.5"><Count n={countOf(n)} tone={n.badge.tone} /></span>}</span>
            {n.name}
          </Link>
        </li>
      ))}
      <li>
        <DropdownMenu>
          <DropdownMenuTrigger className={look(more)}><Ellipsis className="size-5" aria-hidden />More</DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="max-h-[70dvh] w-56">
            {rest.map((n) => <DropdownMenuItem key={n.href} className="gap-3 py-2.5" onClick={() => router.push(n.href)}><n.icon />{n.name}{countOf(n) > 0 && <span className="figure ml-auto text-xs text-soft">{countOf(n)}</span>}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </li>
      <li className="grid place-items-center"><Account /></li>
    </ul>
  );
}
