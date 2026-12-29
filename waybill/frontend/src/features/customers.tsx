"use client";

import { FileUp, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { ByAgent } from "@/components/agents/parts";
import { Brand, Change, Choices, Empty, Figure, Figures, Load, Pager, SearchField, StateTag, Steps, Tag } from "@/components/shared/bits";
import { ListTable } from "@/components/shared/list-table";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { change, count, madShort, points, share } from "@/lib/format";
import { useCan, useParam, usePart, useSearchText } from "@/lib/hooks";
import { CUSTOMER } from "@/lib/names";
import type { Customer, Customers as All } from "@/lib/types";
import { api } from "@/store/api";
import { ImportDialog } from "./customer-import";

export function Customers() {
  const can = useCan();
  const { typed, setTyped, calm } = useSearchText();
  const [state, setState] = useParam("state", "", ["", "ACTIVE", "RISK", "NEW", "PAUSED"]);
  const [open, setOpen] = useState(false);
  const q = api.useCustomersQuery({ q: calm, state, size: 200 });
  const all = api.useCustomersQuery({ size: 200 });
  const n = (key: string) => all.data?.tallies.find((t) => t.key === key)?.count ?? 0;
  return (
    <Page crumbs={[{ name: "Relations" }, { name: "Customers" }]} title="Customers" actions={can("customer") && <><Button variant="outline" onClick={() => setOpen(true)}><FileUp />Import a list</Button><Button nativeButton={false} render={<Link href="/app/customers/new" />}><Plus />Add a customer</Button></>}>
      {all.data && <Numbers all={all.data} />}
      {all.data && <Notice all={all.data.customers} />}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Choices label="State" value={state} onChange={setState} options={[{ value: "", label: "All", count: all.data?.total }, { value: "ACTIVE", label: "Active", count: n("ACTIVE") }, { value: "RISK", label: "Not happy", count: n("RISK") }, { value: "NEW", label: "New", count: n("NEW") }]} />
        <SearchField label="Name, town, branch" value={typed} onChange={setTyped} className="w-60 max-sm:w-full lg:ml-auto" />
      </div>
      <Load q={q}>{(d) => (d.customers.length ? <Table rows={d.customers} /> : <Empty title="No customer fits">Try fewer filters or another word.</Empty>)}</Load>
      {open && <ImportDialog onClose={() => setOpen(false)} />}
    </Page>
  );
}

function Numbers({ all }: { all: All }) {
  const c = all.customers;
  const sum = (of: (x: Customer) => number) => c.reduce((n, x) => n + of(x), 0);
  const loads = sum((x) => x.delivered);
  const before = sum((x) => x.before);
  const inTime = sum((x) => x.delivered * x.onTime) / (loads || 1);
  const was = sum((x) => x.before * x.onTimeBefore) / (before || 1);
  return (
    <Figures>
      <Figure label="Customers" value={count(all.total)}>{count(c.filter((x) => x.active > 0).length)} have loads right now</Figure>
      <Figure label="Revenue in 30 days" value={madShort(sum((x) => x.revenue))} chip={<Change value={change(sum((x) => x.revenue), sum((x) => x.revenueBefore))} />}>against the 30 days before</Figure>
      <Figure label="On time, everybody" value={share(inTime, 1)} chip={<Change value={points(inTime, was)} unit=" points" />}>{count(loads)} deliveries</Figure>
      <Figure label="Not happy" value={count(all.tallies.find((t) => t.key === "RISK")?.count ?? 0)}>health below 75 of 100</Figure>
    </Figures>
  );
}

/** Three customers worth a call: one in trouble, one that grows, one that shrinks. */
function Notice({ all }: { all: Customer[] }) {
  const busy = all.filter((c) => c.delivered + c.before >= 20);
  const grew = (c: Customer) => (c.before ? c.delivered / c.before : 1);
  const worst = [...busy].sort((a, b) => a.health - b.health)[0];
  const rest = busy.filter((c) => c !== worst);
  const up = [...rest].sort((a, b) => grew(b) - grew(a))[0];
  const down = [...rest].filter((c) => c !== up).sort((a, b) => grew(a) - grew(b))[0];
  const cards = [
    worst && worst.health < 80 && { c: worst, tag: <Tag tone="warn">Call them</Tag>, text: `${worst.why}. On time was ${share(worst.onTimeBefore)} before, now it is ${share(worst.onTime)}.` },
    up && grew(up) > 1.1 && { c: up, tag: <Tag tone="lime">Grows</Tag>, text: `${up.delivered} loads in 30 days, ${Math.round((grew(up) - 1) * 100)}% more than before. Good moment for a fixed truck.` },
    down && grew(down) < 0.92 && { c: down, tag: <Tag>Less</Tag>, text: `${down.delivered} loads in 30 days, ${Math.round((1 - grew(down)) * 100)}% fewer than before. Ask what changed.` },
  ].filter((x) => !!x);
  if (!cards.length) return null;
  return (
    <section aria-label="What the Customer Agent noticed" className="mb-5 grid gap-3 lg:grid-cols-3">
      {cards.map(({ c, tag, text }) => (
        <article key={c.id} className="relative rounded-2xl bg-tint p-4">
          <div className="flex items-center justify-between gap-2"><ByAgent agent="CUSTOMER" />{tag}</div>
          <h2 className="mt-3 flex items-center gap-2.5 font-medium"><Brand name={c.name} color={c.color} /><Link href={`/app/customers/${c.id}`} className="ring-focus rounded-sm after:absolute after:inset-0 after:rounded-2xl">{c.name}</Link></h2>
          <p className="mt-1.5 text-[0.8125rem] text-soft">{text}</p>
        </article>
      ))}
    </section>
  );
}

function Table({ rows }: { rows: Customer[] }) {
  const part = usePart(rows, 20);
  return (
    <>
      <ListTable
        label="Customers"
        rows={part.rows}
        href={(c) => `/app/customers/${c.id}`}
        small={(c) => <>{c.city}, {count(c.delivered)} loads in 30 days</>}
        columns={[
          { name: "Company", cell: (c) => <span className="flex items-center gap-3"><Brand name={c.name} color={c.color} className="size-9 text-sm" /><span className="min-w-0 leading-snug"><span className="block truncate font-medium">{c.name}</span><span className="block truncate text-xs text-soft">{c.industry || "no branch"}, {c.city}</span></span></span> },
          { name: "Contact", from: "lg", cell: (c) => c.contact || <span className="text-soft">nobody yet</span> },
          { name: "Active", from: "md", right: true, cell: (c) => <span className="figure">{c.active || <span className="text-soft">0</span>}</span> },
          { name: "Loads, 30 days", from: "md", right: true, cell: (c) => <span className="figure whitespace-nowrap">{count(c.delivered)}<More now={c.delivered} before={c.before} /></span> },
          { name: "On time", from: "md", right: true, cell: (c) => <span className={cn("figure", c.delivered > 0 && c.onTime < 0.92 && "text-warn-ink")}>{c.delivered ? share(c.onTime, 1) : <span className="text-soft">none yet</span>}</span> },
          { name: "Revenue", from: "lg", right: true, cell: (c) => <span className="figure whitespace-nowrap">{madShort(c.revenue)}</span> },
          { name: "With", from: "xl", cell: (c) => c.owner || <span className="text-soft">nobody</span> },
          { name: "Health", right: true, cell: (c) => (c.delivered ? <span className="figure ml-auto block w-24"><span className="font-medium">{c.health}</span><Steps className="mt-1.5" value={c.health / 100} tone={c.health < 75 ? "warn" : "lime"} /></span> : <StateTag of={CUSTOMER} value={c.state} />) },
        ]}
      />
      <Pager page={part.page} pages={part.pages} onChange={part.setPage} />
    </>
  );
}
const More = ({ now, before }: { now: number; before: number }) => {
  const c = change(now, before);
  return c === null || Math.abs(c) < 1 ? null : <span className="ml-1.5 text-xs text-soft">{c > 0 ? "+" : "−"}{Math.abs(Math.round(c))}%</span>;
};
