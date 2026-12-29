"use client";

import { Building2, Ellipsis, LogOut, Moon, Search, Sparkles, Sun, UserRound } from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { cn } from "cn";
import { PersonMark } from "@/components/shared/bits";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { act } from "@/lib/act";
import { useCan, useNow } from "@/lib/hooks";
import { ROLES } from "@/lib/names";
import { minuteOf } from "@/lib/time";
import { setLocation, showAsk, showFinder, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";
import { AskPanel } from "./ask-panel";
import { Bell } from "./bell";
import { Finder } from "./finder";
import { isHere, NAV, type NavItem } from "./nav";

const ROUND = "ring-focus lift grid size-11 shrink-0 place-items-center rounded-full bg-sheet hover:bg-muted aria-expanded:bg-muted";

export function AppShell({ children }: { children: React.ReactNode }) {
  const dispatch = useStoreDispatch();
  const can = useCan();
  const items = NAV.filter((n) => !n.area || can(n.area));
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
    <div className="mx-auto flex min-h-dvh max-w-[100rem] flex-col px-3 sm:px-6 lg:px-8">
      <a href="#main" className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-page focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to the page</a>
      <header className="flex items-center justify-between gap-3 py-4 sm:py-5">
        <Account />
        <nav aria-label="Pages" className="hidden min-w-0 lg:block"><Bar items={items} /></nav>
        <div className="flex shrink-0 items-center gap-2">
          <LocationPick />
          <button type="button" className={ROUND} aria-label="Find a patient or a page" title="Find (Ctrl or ⌘ K)" onClick={() => dispatch(showFinder(true))}><Search className="size-4.5" aria-hidden /></button>
          <Bell className={ROUND} />
          <button type="button" onClick={() => dispatch(showAsk(true))} className="ring-focus flex h-11 items-center gap-2 rounded-full bg-bar px-3.5 text-sm font-medium text-white hover:opacity-90 sm:px-4"><Sparkles className="size-4 text-[var(--glow-a)]" aria-hidden /><span className="max-sm:sr-only">Ask</span></button>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 pb-28 outline-none lg:pb-10">{children}</main>
      <nav aria-label="Pages" className="fixed inset-x-3 bottom-3 z-40 lg:hidden"><PhoneBar items={items} /></nav>
      <Finder />
      <AskPanel />
    </div>
  );
}

function Account() {
  const { data: me } = api.useMeQuery();
  const [logout] = api.useLogoutMutation();
  const { resolvedTheme, setTheme } = useTheme();
  const dispatch = useStoreDispatch();
  const router = useRouter();
  const now = useNow();
  if (!me) return null;
  const hour = now ? minuteOf(now) / 60 : 12;
  const hello = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Your account, ${me.user.name}`} className="ring-focus flex min-w-0 items-center gap-2.5 rounded-full pr-2 text-left">
        <PersonMark name={me.user.name} className="size-11 text-sm" />
        <span className="hidden min-w-0 min-[26rem]:block lg:hidden min-[84rem]:block"><span className="block text-xs text-soft">{hello},</span><span className="block truncate text-sm font-semibold">{me.user.name}</span></span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuGroup><DropdownMenuLabel><span className="block text-sm font-medium text-ink">{me.user.name}</span>{ROLES[me.user.role].name}, {me.network.name}</DropdownMenuLabel></DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/app/settings/account")}><UserRound />Your account</DropdownMenuItem>
        <DropdownMenuItem closeOnClick={false} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>{resolvedTheme === "dark" ? <Sun /> : <Moon />}{resolvedTheme === "dark" ? "Light colors" : "Dark colors"}</DropdownMenuItem>
        <DropdownMenuItem onClick={async () => { if (await act(logout())) { dispatch(api.util.resetApiState()); router.replace("/login"); } }}><LogOut />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LocationPick() {
  const { data } = api.useListsQuery();
  const location = useStoreState((s) => s.ui.location);
  const dispatch = useStoreDispatch();
  const path = usePathname();
  // Only these pages can look at one place.
  if (!data || data.locations.length < 2 || !["/app", "/app/schedule", "/app/flow"].includes(path)) return null;
  const here = data.locations.find((l) => l.id === location);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Location: ${here?.name ?? "All locations"}`} className="ring-focus lift hidden h-11 items-center gap-2 rounded-full bg-sheet px-4 text-sm hover:bg-muted sm:flex"><Building2 className="size-4" aria-hidden /><span className="lg:max-xl:sr-only">{here?.short ?? "All locations"}</span></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuRadioGroup value={here ? location : ""} onValueChange={(v) => dispatch(setLocation(String(v)))}>
          <DropdownMenuRadioItem value="">All locations</DropdownMenuRadioItem>
          {data.locations.map((l) => <DropdownMenuRadioItem key={l.id} value={l.id}>{l.name}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function More({ items, className, children }: { items: NavItem[]; className: string; children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={className}>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={12} className="w-72 rounded-2xl p-1.5">
        {items.map((n) => (
          <DropdownMenuItem key={n.href} className="gap-3 rounded-xl p-2" onClick={() => router.push(n.href)}>
            <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full", isHere(path, n.href) ? "bg-bar text-white" : "bg-well")}><n.icon className="size-4" /></span>
            <span><span className="block font-medium">{n.name}</span>{n.about && <span className="block text-xs text-soft">{n.about}</span>}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const LINK = "relative flex h-9 items-center gap-2 rounded-full px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap";

/** The black bar. The white pill slides to the page you open. */
function Bar({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const first = items.slice(0, 6);
  const rest = items.slice(6);
  const inRest = rest.find((n) => isHere(path, n.href));
  return (
    <ul className="flex items-center gap-0.5 rounded-full bg-bar p-1.5">
      {first.map((n) => {
        const on = isHere(path, n.href);
        return (
          <li key={n.href}>
            <Link href={n.href} aria-current={on ? "page" : undefined} className={cn(LINK, on ? "font-medium text-[#14171a]" : "text-bar-ink hover:text-white")}>
              {on && <motion.span layoutId="here" transition={{ type: "spring", bounce: 0.18, duration: 0.45 }} className="absolute inset-0 rounded-full bg-white" />}
              <n.icon className="relative size-4 shrink-0" aria-hidden /><span className={cn("relative", !on && "max-xl:sr-only")}>{n.name}</span>
            </Link>
          </li>
        );
      })}
      <li>
        <More items={rest} className={cn(LINK, inRest ? "font-medium text-[#14171a]" : "text-bar-ink hover:text-white aria-expanded:text-white")}>
          {inRest && <motion.span layoutId="here" transition={{ type: "spring", bounce: 0.18, duration: 0.45 }} className="absolute inset-0 rounded-full bg-white" />}
          {inRest ? <inRest.icon className="relative size-4" aria-hidden /> : <Ellipsis className="relative size-4" aria-hidden />}
          <span className="relative">{inRest?.name ?? "More"}</span>
        </More>
      </li>
    </ul>
  );
}

function PhoneBar({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const first = items.slice(0, 4);
  const rest = items.slice(4);
  const more = rest.some((n) => isHere(path, n.href));
  const look = (on: boolean) => cn("flex h-13 w-full flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "bg-white font-medium text-[#14171a]" : "text-bar-ink");
  return (
    <ul className="mx-auto grid max-w-md grid-cols-5 gap-0.5 rounded-full bg-bar p-1.5 shadow-xl shadow-black/20">
      {first.map((n) => <li key={n.href}><Link href={n.href} aria-current={isHere(path, n.href) ? "page" : undefined} className={look(isHere(path, n.href))}><n.icon className="size-4.5" aria-hidden />{n.name.replace("Patient flow", "Flow")}</Link></li>)}
      <li><More items={rest} className={look(more)}><Ellipsis className="size-4.5" aria-hidden />More</More></li>
    </ul>
  );
}
