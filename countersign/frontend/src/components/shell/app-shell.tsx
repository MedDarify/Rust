"use client";

import { Bell as BellIcon, Check, ChevronDown, LogOut, Menu, Moon, Plus, Search, Store, Sun, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { Logo, LogoMark } from "@/components/art/logo";
import { AgentMark, PersonMark } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ago, plural } from "@/lib/format";
import { AskIcon, ROLES } from "@/lib/names";
import { useAgents, useBell, useMe, useSend } from "@/lib/queries";
import { AskPanel } from "./ask-panel";
import { Finder } from "./finder";
import { isHere, NAV, type NavItem } from "./nav";

function Badge({ item, className }: { item: NavItem; className?: string }) {
  const bell = useBell().data;
  const n = item.badge ? (bell?.[item.badge] ?? 0) : 0;
  if (!n) return null;
  return <span className={cn("figure grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[0.6875rem] leading-none font-semibold", item.badge === "waiting" ? "bg-brand text-primary-foreground" : "bg-bad text-white dark:text-black", className)}>{n > 99 ? "99+" : n}</span>;
}

/** The narrow bar on the left of a wide screen. */
function RailLink({ item }: { item: NavItem }) {
  const here = isHere(usePathname(), item.href);
  return (
    <Link href={item.href} aria-current={here ? "page" : undefined} className={cn("group relative grid w-full justify-items-center gap-0.5 rounded-lg py-0.5 text-[0.6875rem] leading-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50", here ? "font-semibold text-good" : "text-soft hover:text-ink")}>
      {here && <span aria-hidden className="absolute top-1.5 -left-2 h-6 w-1 rounded-r-full bg-brand" />}
      <span className={cn("relative grid size-8 place-items-center rounded-lg", here ? "bg-brand-soft" : "group-hover:bg-secondary")}>
        <item.icon className="size-4.5" aria-hidden />
        <Badge item={item} className="absolute -top-1.5 -right-2 ring-2 ring-sheet" />
      </span>
      {item.name}
    </Link>
  );
}

function Live() {
  const agents = useAgents().data;
  if (!agents) return null;
  const on = agents.filter((a) => !a.agent.paused).length;
  return <Link href="/app/agents" title={`${on} of ${agents.length} agents are on`} className="flex h-6 items-center gap-1.5 rounded-full bg-good-soft px-2.5 text-xs font-medium text-good outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><span aria-hidden className={cn("size-1.5 rounded-full", on ? "bg-good" : "bg-soft")} />{on} on</Link>;
}

function Rail() {
  const all = NAV.flat();
  return (
    <aside className="fixed inset-y-3 left-3 z-30 hidden w-20 flex-col items-center gap-1 overflow-y-auto rounded-xl bg-sheet px-2 py-3 lift [scrollbar-width:none] lg:flex">
      <Link href="/app" aria-label="Countersign, home" className="mb-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><LogoMark className="size-10" /></Link>
      <nav aria-label="Main" className="grid w-full gap-1">{all.slice(0, -1).map((i) => <RailLink key={i.href} item={i} />)}</nav>
      <div className="mt-auto grid w-full justify-items-center gap-1 pt-2"><Live /><ThemeButton /><RailLink item={all[all.length - 1]} /></div>
    </aside>
  );
}

function MenuList({ onGo }: { onGo: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="All pages" className="grid gap-1">
      {NAV.flat().map((item) => {
        const here = isHere(path, item.href);
        return <Link key={item.href} href={item.href} onClick={onGo} aria-current={here ? "page" : undefined} className={cn("flex h-11 items-center gap-3 rounded-lg px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50", here ? "bg-brand-soft font-semibold text-good" : "hover:bg-muted")}><item.icon className="size-5" aria-hidden />{item.name}<Badge item={item} className="ml-auto" /></Link>;
      })}
    </nav>
  );
}

function StoreSwitch() {
  const me = useMe().data;
  const send = useSend<{ id: string }>({ quiet: true });
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm({ name: "" });
  if (!me) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex min-w-0 items-center gap-2.5 rounded-full py-1 pr-3 pl-1 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-page"><Store className="size-4.5" /></span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{me.store.name}</span>
            <span className="block truncate text-xs text-soft">{plural(me.channels, "channel")}, {ROLES[me.role].name.toLowerCase()}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-soft" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60" align="start">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Your stores</DropdownMenuLabel>
            {me.stores.map((s) => (
              <DropdownMenuItem key={s.id} onClick={() => s.id !== me.store.id && send.mutate({ path: `/stores/${s.id}/switch` }, { onSuccess: () => router.push("/app") })}>
                <span className="truncate">{s.name}</span>
                {s.id === me.store.id && <Check className="ml-auto" aria-label="Open now" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setOpen(true)}><Plus />Open another store</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <FormDialog open={open} onClose={() => setOpen(false)} title="Open another store" note="It gets its own products, orders, team and agents." submit="Open store" busy={send.isPending} error={otherError(send.error, ["name"])} onSubmit={() => send.mutate({ path: "/stores", body: form.values }, { onSuccess: () => { setOpen(false); router.push("/onboarding"); } })}>
        <TextField label="Store name" autoFocus error={errorOf(send.error, "name")} {...form.text("name")} />
      </FormDialog>
    </>
  );
}

function Notifications() {
  const bell = useBell();
  const seen = useSend();
  const n = bell.data?.new ?? 0;
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o && n) seen.mutate({ path: "/bell" }); }}>
      <PopoverTrigger render={<Button variant="ghost" size="icon-lg" />} aria-label={n ? `Notifications, ${n} new` : "Notifications"} className="relative">
        <BellIcon className="size-4.5" />
        {n > 0 && <span className="figure absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[0.6875rem] font-semibold text-white ring-2 ring-sheet dark:text-black">{n > 9 ? "9+" : n}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0">
        <p className="border-b px-4 py-3 font-semibold">Notifications</p>
        <ul className="max-h-[60dvh] overflow-y-auto">
          {bell.data?.items.map((i) => (
            <li key={i.id} className="border-b last:border-0">
              <Link href={i.link ?? "/app"} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:bg-muted">
                {i.agent ? <AgentMark kind={i.agent} /> : <span className="grid size-7 shrink-0 place-items-center rounded-md bg-bad-soft text-bad-ink"><BellIcon className="size-4" /></span>}
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2"><span className="text-sm font-medium">{i.title}</span>{i.new && <span className="size-2 shrink-0 rounded-full bg-brand"><span className="sr-only">New</span></span>}</span>
                  <span className="line-clamp-2 text-sm text-soft">{i.body}</span>
                  <span className="text-xs text-soft">{ago(i.at)}</span>
                </span>
              </Link>
            </li>
          ))}
          {bell.data?.items.length === 0 && <li className="px-4 py-8 text-center text-sm text-soft">Nothing right now. New slips and alerts show up here.</li>}
        </ul>
        <Link href="/app/settings/you" onClick={() => setOpen(false)} className="border-t px-4 py-2.5 text-sm text-soft hover:text-ink">Choose what you get</Link>
      </PopoverContent>
    </Popover>
  );
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" aria-label="Switch between light and dark" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <Sun className="hidden size-4.5 dark:block" /><Moon className="size-4.5 dark:hidden" />
    </Button>
  );
}

function You() {
  const me = useMe().data;
  const out = useSend();
  if (!me) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Your account" className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><PersonMark name={me.user.name} className="size-9 bg-brand-soft text-good" /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel><span className="block truncate text-sm font-medium text-ink">{me.user.name}</span><span className="block truncate font-normal">{me.user.email}</span></DropdownMenuLabel>
          <DropdownMenuItem render={<Link href="/app/settings/you" />}><UserRound />Your account</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* A full page load, so nothing of this person's data stays in memory. */}
        <DropdownMenuItem onClick={() => out.mutate({ path: "/auth/logout" }, { onSuccess: () => window.location.replace("/login") })}><LogOut />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [find, setFind] = useState(false);
  const [ask, setAsk] = useState<{ open: boolean; question?: string }>({ open: false });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFind((f) => !f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const tabs = [NAV[0][0], NAV[0][1], NAV[1][0]];
  const openAsk = () => setAsk({ open: true });
  const tab = "relative grid h-16 place-content-center justify-items-center gap-0.5 text-[0.6875rem] outline-none focus-visible:bg-muted";
  return (
    <div className="lg:pl-23">
      <a href="#main" className="sr-only z-50 rounded-lg bg-ink px-3 py-2 text-page focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to the page</a>
      <Rail />
      <div className="mx-auto min-w-0 max-w-[92rem] px-3 sm:px-4">
        <div className="sticky top-0 z-30 bg-page/85 py-3 backdrop-blur-md">
          <header className="flex h-14 items-center gap-1 rounded-xl bg-sheet px-2 lift sm:gap-2 sm:px-3">
            <div className="min-w-0 max-sm:flex-1 lg:flex-1"><StoreSwitch /></div>
            <button type="button" onClick={() => setFind(true)} className="hidden h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-secondary px-4 text-sm text-soft outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex lg:max-w-md">
              <Search className="size-4 shrink-0" aria-hidden /><span className="truncate">Find an order, product or person</span><kbd className="ml-auto font-sans text-xs">⌘K</kbd>
            </button>
            <div className="flex items-center justify-end gap-1 sm:gap-2 lg:flex-1">
              <Button variant="ghost" size="icon-lg" className="sm:hidden" aria-label="Find" onClick={() => setFind(true)}><Search className="size-4.5" /></Button>
              <Notifications />
              <You />
              <Button size="lg" className="max-lg:hidden" onClick={openAsk} aria-label="Ask about your store"><AskIcon />Ask</Button>
            </div>
          </header>
        </div>
        <main id="main" tabIndex={-1} className="pt-1 pb-28 outline-none lg:pb-8">{children}</main>
      </div>
      <nav aria-label="Main, short" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-sheet pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map((t) => {
          const here = isHere(path, t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={here ? "page" : undefined} className={cn(tab, here ? "font-semibold text-good" : "text-soft")}>
              <span className={cn("relative grid h-7 w-11 place-items-center rounded-full", here && "bg-brand-soft")}><t.icon className="size-5" aria-hidden /><Badge item={t} className="absolute -top-1.5 right-0 ring-2 ring-sheet" /></span>{t.name}
            </Link>
          );
        })}
        <button type="button" onClick={openAsk} className={cn(tab, "text-soft")}><span className="grid h-7 place-items-center"><AskIcon className="size-5" aria-hidden /></span>Ask</button>
        <button type="button" onClick={() => setMenu(true)} className={cn(tab, "text-soft")}><span className="grid h-7 place-items-center"><Menu className="size-5" aria-hidden /></span>More</button>
      </nav>
      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left">
          <SheetHeader><SheetTitle><Logo /></SheetTitle></SheetHeader>
          <div className="grid gap-5 overflow-y-auto px-3 pb-6"><MenuList onGo={() => setMenu(false)} /><div className="flex items-center gap-2 px-1 text-sm text-soft"><ThemeButton />Light or dark</div></div>
        </SheetContent>
      </Sheet>
      <Finder open={find} onOpenChange={setFind} onAsk={(question) => setAsk({ open: true, question })} />
      <AskPanel open={ask.open} question={ask.question} onClose={() => setAsk({ open: false })} />
    </div>
  );
}
