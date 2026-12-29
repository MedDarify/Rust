"use client";

import { Building2, IdCard, type LucideIcon, Package, Plus, TriangleAlert, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useCalm, useCan } from "@/lib/hooks";
import { pageOf } from "@/lib/names";
import type { Right } from "@/lib/types";
import { showFinder, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";
import { PAGES } from "./nav";

const KINDS: [kind: string, name: string, icon: LucideIcon][] = [["shipment", "Shipments", Package], ["exception", "Exceptions", TriangleAlert], ["customer", "Customers", Building2], ["driver", "Drivers", IdCard], ["vehicle", "Vehicles", Truck]];
const DO: { href: string; name: string; right: Right }[] = [
  { href: "/app/shipments/new", name: "New shipment", right: "load" },
  { href: "/app/drivers/new", name: "Add a driver", right: "fleet" },
  { href: "/app/vehicles/new", name: "Add a truck", right: "fleet" },
  { href: "/app/customers/new", name: "Add a customer", right: "customer" },
];

export function Finder() {
  const open = useStoreState((s) => s.ui.finder);
  const dispatch = useStoreDispatch();
  const can = useCan();
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim(), 160);
  const long = calm.length > 1;
  const { currentData } = api.useSearchQuery(calm, { skip: !long || !open });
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
  const has = (x: { name: string }) => x.name.toLowerCase().includes(word);
  const pages = PAGES.filter(has);
  const things = DO.filter((d) => can(d.right) && has(d));
  const groups = long && currentData ? KINDS.map(([kind, name, Icon]) => ({ kind, name, Icon, hits: currentData.hits.filter((h) => h.kind === kind) })).filter((g) => g.hits.length) : [];
  // Enter opens the best match. When the matches change, the first one is picked again.
  const first = groups[0]?.hits[0].id ?? things[0]?.href ?? pages[0]?.href ?? "";
  const [picked, setPicked] = useState({ first, value: first });
  return (
    <CommandDialog className="sm:max-w-xl" open={open} onOpenChange={(o) => !o && close()} title="Find" description="Find a shipment, a customer, a driver, a truck or a page">
      {/* The server already filtered, so the list shows what it gets. */}
      <Command shouldFilter={false} value={picked.first === first ? picked.value : first} onValueChange={(value) => setPicked({ first, value })}>
        <CommandInput placeholder="A number like WB-46475, a town or a name" value={q} onValueChange={setQ} />
        <CommandList className="max-h-[min(60dvh,28rem)]">
          <CommandEmpty>Nothing found.</CommandEmpty>
          {groups.map(({ kind, name, Icon, hits }) => (
            <CommandGroup key={kind} heading={name}>
              {hits.map((h) => <CommandItem key={h.id} value={h.id} onSelect={() => go(pageOf(kind, h.id))}><Icon /><span className="truncate">{h.title}</span><span className="ml-auto max-w-[45%] shrink-0 truncate text-xs text-soft">{h.note}</span></CommandItem>)}
            </CommandGroup>
          ))}
          {things.length > 0 && <CommandGroup heading="Do something">{things.map((d) => <CommandItem key={d.href} value={d.href} onSelect={() => go(d.href)}><Plus />{d.name}</CommandItem>)}</CommandGroup>}
          {pages.length > 0 && <CommandGroup heading="Pages">{pages.map((p) => <CommandItem key={p.href} value={p.href} onSelect={() => go(p.href)}><p.icon />{p.name}</CommandItem>)}</CommandGroup>}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
