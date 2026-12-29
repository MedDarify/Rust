"use client";

import { Boxes, ShoppingCart, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { AskIcon } from "@/lib/names";
import { useMe, useSearch, type Hit } from "@/lib/queries";
import { NAV } from "./nav";

export function Finder({ open, onOpenChange, onAsk }: { open: boolean; onOpenChange: (o: boolean) => void; onAsk: (q: string) => void }) {
  const [q, setQ] = useState("");
  const late = useDeferredValue(q);
  const hits = useSearch(late).data;
  const prefix = useMe().data?.store.order_prefix;
  const router = useRouter();
  const close = () => {
    onOpenChange(false);
    setQ("");
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };
  const long = q.trim().length > 1;
  const pages = NAV.flat().filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const groups: [string, Hit[], typeof Boxes, string, (h: Hit) => string][] = long && hits
    ? [["Orders", hits.orders, ShoppingCart, "/app/orders/", (h) => `${prefix}-${h.title}`], ["Products", hits.products, Boxes, "/app/products/", (h) => h.title], ["Customers", hits.customers, UserRound, "/app/customers/", (h) => h.title]]
    : [];
  // Enter opens the best match. When the matches change, the first one is picked again.
  const first = groups.find(([, list]) => list.length)?.[1][0].id ?? pages[0]?.href ?? "ask";
  const [picked, setPicked] = useState({ first, value: first });
  return (
    <CommandDialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : close())} title="Find" description="Find an order, product or person, or ask a question">
      {/* The server already filtered, so the list shows what it gets. */}
      <Command shouldFilter={false} value={picked.first === first ? picked.value : first} onValueChange={(value) => setPicked({ first, value })}>
        <CommandInput placeholder="Find an order, product or person" value={q} onValueChange={setQ} />
        <CommandList className="max-h-[min(60dvh,26rem)]">
          <CommandEmpty>Nothing found.</CommandEmpty>
          {groups.map(([name, list, Icon, base, title]) => list.length > 0 && (
            <CommandGroup key={name} heading={name}>
              {list.map((h) => <CommandItem key={h.id} value={h.id} onSelect={() => go(base + h.id)}><Icon /><span className="truncate">{title(h)}</span><span className="ml-auto truncate text-xs text-soft">{h.sub}</span></CommandItem>)}
            </CommandGroup>
          ))}
          {pages.length > 0 && (
            <CommandGroup heading="Pages">
              {pages.map((p) => <CommandItem key={p.href} value={p.href} onSelect={() => go(p.href)}><p.icon />{p.name}</CommandItem>)}
            </CommandGroup>
          )}
          {long && (
            <CommandGroup heading="Ask">
              <CommandItem value="ask" onSelect={() => { const question = q.trim(); close(); onAsk(question); }}><AskIcon /><span className="truncate">Ask: {q.trim()}</span></CommandItem>
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
