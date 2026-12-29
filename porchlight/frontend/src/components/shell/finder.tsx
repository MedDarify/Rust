"use client";

import { CalendarPlus, type LucideIcon, PhoneIncoming, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Face } from "@/components/shared/face";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { wants } from "@/lib/format";
import { useCalm } from "@/lib/hooks";
import { CHANNELS } from "@/lib/names";
import { ago } from "@/lib/time";
import { show, useStoreDispatch, useStoreState, type Window } from "@/store";
import { api } from "@/store/api";
import { MAIN, MORE } from "./nav";

const DO: { window: Window; name: string; icon: LucideIcon }[] = [
  { window: "visit", name: "Book a visit", icon: CalendarPlus },
  { window: "person", name: "Add a person", icon: UserPlus },
  { window: "practice", name: "Let a pretend customer call", icon: PhoneIncoming },
];

/** ⌘K: people, conversations, pages, and the things one does often. */
export function Finder() {
  const open = useStoreState((s) => s.ui.open === "find");
  const dispatch = useStoreDispatch();
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim(), 160);
  const skip = calm.length < 2 || !open;
  const people = api.usePeopleQuery({ q: calm }, { skip }).currentData?.people.slice(0, 6) ?? [];
  const talks = api.useTalksQuery({ q: calm }, { skip }).currentData?.talks.slice(0, 5) ?? [];
  const router = useRouter();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      dispatch(show("find"));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dispatch]);
  const close = (next: Window | null = null) => {
    dispatch(show(next));
    setQ("");
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };
  const word = q.trim().toLowerCase();
  const has = (x: { name: string }) => x.name.toLowerCase().includes(word);
  const pages = [...MAIN, ...MORE].filter(has);
  const things = DO.filter(has);
  // Enter opens the best match. When the matches change, the first one is picked again.
  const first = people[0]?.id ?? talks[0]?.id ?? pages[0]?.href ?? things[0]?.name ?? "";
  const [picked, setPicked] = useState({ first, value: first });
  return (
    <CommandDialog className="rounded-2xl sm:max-w-xl" open={open} onOpenChange={(o) => !o && close()} title="Find" description="Find a person, a conversation or a page">
      {/* The server already filtered, so the list shows what it gets. */}
      <Command shouldFilter={false} value={picked.first === first ? picked.value : first} onValueChange={(value) => setPicked({ first, value })}>
        <CommandInput placeholder="Find a person, a conversation or a page" value={q} onValueChange={setQ} />
        <CommandList className="max-h-[min(60dvh,28rem)]">
          <CommandEmpty>Nothing found.</CommandEmpty>
          {people.length > 0 && !skip && <CommandGroup heading="People">{people.map((p) => <CommandItem key={p.id} value={p.id} onSelect={() => go(`/app/people/${p.id}`)}><Face face={p.face} className="size-7" /><span className="truncate">{p.name}</span><span className="ml-auto max-w-[50%] truncate text-xs text-soft">{wants(p.want) || p.step}</span></CommandItem>)}</CommandGroup>}
          {talks.length > 0 && !skip && <CommandGroup heading="Conversations">{talks.map((t) => { const Icon = CHANNELS[t.channel].icon; return <CommandItem key={t.id} value={t.id} onSelect={() => go(`/app/conversations/${t.id}`)}><Icon /><span className="truncate">{t.short || t.subject}</span><span className="ml-auto shrink-0 text-xs text-soft">{ago(t.startedAt)}</span></CommandItem>; })}</CommandGroup>}
          {pages.length > 0 && <CommandGroup heading="Pages">{pages.map((p) => <CommandItem key={p.href} value={p.href} onSelect={() => go(p.href)}><p.icon />{p.name}</CommandItem>)}</CommandGroup>}
          {things.length > 0 && <CommandGroup heading="Do something">{things.map((d) => <CommandItem key={d.name} value={d.name} onSelect={() => close(d.window)}><d.icon />{d.name}</CommandItem>)}</CommandGroup>}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
