"use client";

import { Boxes, Building2, Cog, Factory, Handshake, type LucideIcon, ReceiptText, ShoppingCart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useCalm } from "@/lib/hooks";
import { pageOf } from "@/lib/names";
import { readDays } from "@/lib/time";
import { showFinder, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";
import type { NavItem } from "./nav";

const KINDS: [kind: string, name: string, icon: LucideIcon][] = [["work-order", "Work orders", Factory], ["work-center", "Machines", Cog], ["item", "Items", Boxes], ["order", "Orders", Handshake], ["customer", "Customers", Building2], ["purchase-order", "Purchase orders", ShoppingCart], ["invoice", "Invoices", ReceiptText]];

export function Finder({ items }: { items: NavItem[] }) {
  const open = useStoreState((s) => s.ui.finder);
  const dispatch = useStoreDispatch();
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim(), 160);
  const long = calm.length > 1;
  const { currentData } = api.useSearchQuery(calm, { skip: !long });
  const router = useRouter();
  const close = () => {
    dispatch(showFinder(false));
    setQ("");
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };
  const word = q.trim().toLowerCase();
  const pages = items.flatMap((n) => (n.tabs.length > 1 ? n.tabs.map((t) => ({ href: t.href, name: t.name, icon: n.icon })) : [{ href: n.href, name: n.name, icon: n.icon }])).filter((p) => p.name.toLowerCase().includes(word));
  const groups = long && currentData ? KINDS.map(([kind, name, Icon]) => ({ name, Icon, hits: currentData.hits.filter((h) => h.kind === kind) })).filter((g) => g.hits.length) : [];
  // Enter opens the best match. When the matches change, the first one is picked again.
  const first = groups[0]?.hits[0].id ?? pages[0]?.href ?? "";
  const [picked, setPicked] = useState({ first, value: first });
  return (
    <CommandDialog className="sm:max-w-xl" open={open} onOpenChange={(o) => !o && close()} title="Find" description="Find an order, a machine, an item, a customer or a page">
      {/* The server already filtered, so the list shows what it gets. */}
      <Command shouldFilter={false} value={picked.first === first ? picked.value : first} onValueChange={(value) => setPicked({ first, value })}>
        <CommandInput placeholder="Number or name, such as WO-24650" value={q} onValueChange={setQ} />
        <CommandList className="max-h-[min(60dvh,26rem)]">
          <CommandEmpty>Nothing found.</CommandEmpty>
          {groups.map(({ name, Icon, hits }) => (
            <CommandGroup key={name} heading={name}>
              {hits.map((h) => <CommandItem key={h.id} value={h.id} onSelect={() => go(pageOf(h))}><Icon /><span className="truncate">{h.title}</span><span className="ml-auto shrink-0 text-xs text-soft">{readDays(h.note)}</span></CommandItem>)}
            </CommandGroup>
          ))}
          {pages.length > 0 && <CommandGroup heading="Pages">{pages.map((p) => <CommandItem key={p.href} value={p.href} onSelect={() => go(p.href)}><p.icon />{p.name}</CommandItem>)}</CommandGroup>}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
