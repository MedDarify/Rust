"use client";

import { Bot, FilePlus, FileText, FolderKanban, FolderPlus, LibraryBig, type LucideIcon, Mail, MessageSquare, MessageSquarePlus, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import type { Hit } from "@/gen/views";
import { useCalm } from "@/lib/hooks";
import { showFinder, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";
import { PAGES } from "./nav";

const KINDS: [kind: Hit["kind"], name: string, icon: LucideIcon][] = [["chat", "Chats", MessageSquare], ["file", "Files", LibraryBig], ["doc", "Documents", FileText], ["project", "Projects", FolderKanban], ["agent", "Agents", Bot], ["mail", "Mail", Mail]];
const DO: { href: string; name: string; icon: LucideIcon }[] = [
  { href: "/app/chats", name: "New chat", icon: MessageSquarePlus },
  { href: "/app/library?do=upload", name: "Upload files", icon: Upload },
  { href: "/app/documents?do=new", name: "New document", icon: FilePlus },
  { href: "/app/projects?do=new", name: "New project", icon: FolderPlus },
  { href: "/app/agents/new", name: "New agent", icon: Bot },
];

/** ⌘K: everything in the workspace, every page, and the things one does often. */
export function Finder() {
  const open = useStoreState((s) => s.ui.finder);
  const dispatch = useStoreDispatch();
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim(), 160);
  const long = calm.length > 1;
  const { currentData } = api.useSearchQuery(calm, { skip: !long || !open });
  const router = useRouter();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      dispatch(showFinder(true));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dispatch]);
  const close = () => {
    dispatch(showFinder(false));
    setQ("");
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };
  const word = q.trim().toLowerCase();
  const has = (x: { name: string }) => x.name.toLowerCase().includes(word);
  const pages = PAGES.filter(has);
  const things = DO.filter(has);
  const groups = long && currentData ? KINDS.map(([kind, name, Icon]) => ({ kind, name, Icon, hits: currentData.filter((h) => h.kind === kind) })).filter((g) => g.hits.length) : [];
  // Enter opens the best match. When the matches change, the first one is picked again.
  const first = groups[0] ? `${groups[0].kind}${groups[0].hits[0].id}` : (things[0]?.name ?? pages[0]?.href ?? "");
  const [picked, setPicked] = useState({ first, value: first });
  return (
    <CommandDialog className="rounded-3xl sm:max-w-xl" open={open} onOpenChange={(o) => !o && close()} title="Find" description="Find a chat, a file, a document, an agent, a letter or a page">
      {/* The server already filtered, so the list shows what it gets. */}
      <Command shouldFilter={false} value={picked.first === first ? picked.value : first} onValueChange={(value) => setPicked({ first, value })}>
        <CommandInput placeholder="Find a chat, a file or a page" value={q} onValueChange={setQ} />
        <CommandList className="max-h-[min(60dvh,28rem)]">
          <CommandEmpty>Nothing found.</CommandEmpty>
          {groups.map(({ kind, name, Icon, hits }) => (
            <CommandGroup key={kind} heading={name}>
              {hits.map((h) => <CommandItem key={h.id} value={kind + h.id} onSelect={() => go(h.href)}><Icon /><span className="truncate">{h.title}</span><span className="ml-auto max-w-[45%] shrink-0 truncate text-xs text-soft">{h.note}</span></CommandItem>)}
            </CommandGroup>
          ))}
          {things.length > 0 && <CommandGroup heading="Do something">{things.map((d) => <CommandItem key={d.name} value={d.name} onSelect={() => go(d.href)}><d.icon />{d.name}</CommandItem>)}</CommandGroup>}
          {pages.length > 0 && <CommandGroup heading="Pages">{pages.map((p) => <CommandItem key={p.href} value={p.href} onSelect={() => go(p.href)}><p.icon />{p.name}</CommandItem>)}</CommandGroup>}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
