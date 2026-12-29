"use client";

import { FileText, Mail, MapPin, MessageSquare, Pencil, Phone, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { ByAgent } from "@/components/agents/parts";
import { OnTimeLine } from "@/components/charts/charts";
import { MessageDialog } from "@/components/inbox/message";
import { Brand, Card, Change, Load, Panel, Person, Row, StateTag, Steps, Tag, Tile } from "@/components/shared/bits";
import { lateness, ShipmentTag, wayOf } from "@/components/shipment/parts";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { bytes, change, count, mad, madShort, plural, points, share } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { CUSTOMER, PAPER, PAPER_STATE } from "@/lib/names";
import { ago, date, when } from "@/lib/time";
import type { CustomerFile, Fact, Shipment } from "@/lib/types";
import { api } from "@/store/api";
import { CustomerDialog } from "./customer-form";
import { Loads } from "./driver";

export function CustomerPage({ id }: { id: string }) {
  const q = api.useCustomerQuery(id);
  return q.data ? <File file={q.data} /> : <Page crumbs={[{ name: "Customers", href: "/app/customers" }, { name: id }]} title="Customer"><Load q={q}>{() => null}</Load></Page>;
}

const TABS = ["overview", "messages", "papers", "places"] as const;
function File({ file }: { file: CustomerFile }) {
  const c = file.customer;
  const can = useCan();
  const [tab, setTab] = useParam<(typeof TABS)[number]>("tab", "overview", TABS);
  const [open, setOpen] = useState<"" | "message" | "edit">("");
  const main = file.contacts.find((x) => x.main) ?? file.contacts[0];
  return (
    <Page
      crumbs={[{ name: "Customers", href: "/app/customers" }, { name: c.name }]}
      title={<span className="flex items-center gap-3.5"><Brand name={c.name} color={c.color} className="size-12 rounded-2xl text-xl" />{c.name}</span>}
      tag={<StateTag of={CUSTOMER} value={c.state} />}
      actions={<>{can("message") && <Button variant="outline" onClick={() => setOpen("message")}><MessageSquare />Message</Button>}{can("customer") && <Button variant="outline" onClick={() => setOpen("edit")}><Pencil />Edit</Button>}{can("load") && <Button nativeButton={false} render={<Link href="/app/shipments/new" />}><Plus />Book a shipment</Button>}</>}
    >
      <div className="grid gap-5 lg:grid-cols-[17.5rem_minmax(0,1fr)]">
        <Side file={file} />
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="min-w-0 gap-4">
          <TabsList variant="line" className="mb-1 w-full justify-start gap-4 overflow-x-auto border-b">
            <TabsTrigger value="overview" className="flex-none">Overview</TabsTrigger>
            <TabsTrigger value="messages" className="flex-none">Messages</TabsTrigger>
            <TabsTrigger value="papers" className="flex-none">Papers</TabsTrigger>
            <TabsTrigger value="places" className="flex-none">Places<span className="figure text-xs text-soft">{file.sites.length}</span></TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="grid content-start gap-4"><Overview file={file} /></TabsContent>
          <TabsContent value="messages"><Messages id={c.id} /></TabsContent>
          <TabsContent value="papers"><Papers id={c.id} /></TabsContent>
          <TabsContent value="places"><Places file={file} /></TabsContent>
        </Tabs>
      </div>
      {open === "message" && <MessageDialog to={{ kind: "CUSTOMER", customerId: c.id, name: main?.name ?? c.name, company: c.name }} onClose={() => setOpen("")} />}
      {open === "edit" && <CustomerDialog customer={c} onClose={() => setOpen("")} />}
    </Page>
  );
}

function Side({ file }: { file: CustomerFile }) {
  const c = file.customer;
  const most = Math.max(1, ...file.lanes.map((l) => l.count));
  return (
    <aside className="grid content-start gap-4">
      <Panel>
        <p className="text-[0.8125rem] text-soft">Health</p>
        <p className="figure mt-0.5"><span className="thin text-5xl">{c.delivered ? c.health : "new"}</span>{c.delivered > 0 && <span className="ml-1.5 text-[0.8125rem] text-soft">of 100</span>}</p>
        {c.delivered > 0 && <Steps className="mt-3" value={c.health / 100} tone={c.health < 75 ? "warn" : "lime"} />}
        <p className="mt-2 text-xs text-soft">{c.delivered ? c.why : "It gets a number after the first deliveries."}</p>
        <dl className="mt-4 border-t">
          <Row label="With">{c.owner || "nobody"}</Row>
          <Row label="Customer since">{date(c.since)}</Row>
          <Row label="Branch">{c.industry || "unknown"}</Row>
          <Row label="Pays within">{plural(c.terms, "day")}</Row>
          <Row label="Credit limit">{c.credit ? mad(c.credit) : "none"}</Row>
          <Row label="Price">{c.ratePerKm.toFixed(1)} MAD a km</Row>
          {c.website && <Row label="Website">{c.website}</Row>}
        </dl>
        {c.note && <p className="mt-3 rounded-xl bg-sheet p-3 text-[0.8125rem]">{c.note}</p>}
      </Panel>
      <Panel title="People">
        <ul className="grid gap-1.5">
          {file.contacts.map((p) => (
            <li key={p.id} className="flex items-center gap-1 rounded-xl bg-sheet p-2.5 text-[0.8125rem]">
              <Person name={p.name} sub={p.job || "contact"} className="flex-1" />
              {p.phone && <Button variant="ghost" size="icon-sm" nativeButton={false} aria-label={`Call ${p.name}`} render={<a href={`tel:${p.phone.replace(/\s/g, "")}`} />}><Phone /></Button>}
              {p.email && <Button variant="ghost" size="icon-sm" nativeButton={false} aria-label={`Email ${p.name}`} render={<a href={`mailto:${p.email}`} />}><Mail /></Button>}
            </li>
          ))}
          {!file.contacts.length && <li className="text-[0.8125rem] text-soft">Nobody yet.</li>}
        </ul>
      </Panel>
      {file.lanes.length > 0 && (
        <Panel title="Main ways" note="30 days">
          <ul className="grid gap-3">{file.lanes.slice(0, 5).map((l) => <li key={l.from + l.to} className="text-[0.8125rem]"><p className="flex justify-between gap-2"><span className="truncate">{l.from} to {l.to}</span><span className="figure shrink-0 text-xs text-soft">{plural(l.count, "load")}</span></p><span aria-hidden className="mt-1 block h-1 rounded-full bg-well"><span className="block h-full rounded-full bg-ink" style={{ width: `${(l.count / most) * 100}%` }} /></span></li>)}</ul>
        </Panel>
      )}
    </aside>
  );
}

const TONE = { good: "good", bad: "bad", warn: "warn" } as const;
function Brief({ facts }: { facts: Fact[] }) {
  if (!facts.length) return null;
  const lead = facts.filter((f) => f.label === "Loads" || f.label === "On time" || f.label === "Right now");
  const rest = facts.filter((f) => !lead.includes(f));
  return (
    <Panel tone="agent" title={<ByAgent agent="CUSTOMER">Brief of the Customer Agent</ByAgent>}>
      <p className="max-w-[68ch] text-lg leading-snug font-normal text-pretty">{(lead.length ? lead : facts).map((f) => f.value).join(" ")}</p>
      {lead.length > 0 && rest.length > 0 && <ul className="mt-4 grid gap-2 sm:grid-cols-2">{rest.map((f) => <li key={f.label} className="rounded-xl bg-sheet p-3 text-[0.8125rem]"><Tag tone={TONE[f.tone as keyof typeof TONE] ?? "plain"}>{f.label}</Tag><p className="mt-1.5">{f.value}</p></li>)}</ul>}
    </Panel>
  );
}

function Overview({ file }: { file: CustomerFile }) {
  const c = file.customer;
  const row = (s: Shipment, late?: boolean) => ({ id: s.id, name: wayOf(s), sub: `${s.id}, ${s.doneAt ? when(s.doneAt) : s.eta ? `arrives ${when(s.eta)}` : `leaves ${when(s.leavesAt)}`}`, customer: s.customer, color: s.color, tag: late ? <Tag tone="warn">{lateness(s)}</Tag> : <ShipmentTag shipment={s} /> });
  return (
    <>
      <Brief facts={file.brief} />
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4 [&_.thin]:text-[1.75rem] [&_.thin]:leading-9">
        <Tile label="Active" value={count(c.active)} href={`/app/shipments?customer=${c.id}`}>loads right now</Tile>
        <Tile label="Delivered" value={count(c.delivered)} chip={<Change value={change(c.delivered, c.before)} />}>in 30 days</Tile>
        <Tile label="On time" value={c.delivered ? share(c.onTime, 1) : "none yet"} chip={c.before > 0 && <Change value={points(c.onTime, c.onTimeBefore)} unit=" pt" />}>{c.before ? `${share(c.onTimeBefore, 1)} before` : "in 30 days"}</Tile>
        <Tile label="Revenue" value={madShort(c.revenue)} chip={<Change value={change(c.revenue, c.revenueBefore)} />}>in 30 days</Tile>
      </dl>
      {file.onTime.some((d) => d.other > 0) && <OnTimeLine days={file.onTime} title="On time, day by day" note="The last 30 days" />}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Active loads" action={<Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/app/shipments?customer=${c.id}`} />}>All {c.active || ""}</Button>}>{file.active.length ? <Loads rows={file.active.slice(0, 6).map((s) => row(s))} /> : <p className="-mt-1 text-[0.8125rem] text-soft">Nothing is on its way.</p>}</Panel>
        <Panel title="Was late">{file.late.length ? <Loads rows={file.late.slice(0, 6).map((s) => row(s, true))} /> : <p className="-mt-1 text-[0.8125rem] text-soft">Not once in 30 days.</p>}</Panel>
      </div>
    </>
  );
}

function Messages({ id }: { id: string }) {
  const q = api.useThreadsQuery({ customer: id, state: "EVERY", size: 30 });
  const now = useNow();
  return (
    <Load q={q} rows={1}>
      {({ threads }) => threads.length ? (
        <ul className="grid gap-1.5 rounded-2xl bg-panel p-2">{threads.map((t) => <li key={t.id} className="relative rounded-xl bg-sheet p-3.5 text-[0.8125rem] hover:bg-muted"><p className="flex justify-between gap-3"><Link href={`/app/inbox?t=${t.id}`} className="ring-focus rounded-sm font-medium after:absolute after:inset-0">{t.subject}</Link><span className="figure shrink-0 text-xs text-soft">{now ? ago(t.lastAt, now) : when(t.lastAt)}</span></p><p className="mt-0.5 truncate text-soft">{t.last}</p></li>)}</ul>
      ) : <p className="rounded-2xl bg-panel p-5 text-[0.8125rem] text-soft">No message so far.</p>}
    </Load>
  );
}
function Papers({ id }: { id: string }) {
  const q = api.usePapersQuery({ customer: id, size: 40 });
  return (
    <Load q={q} rows={1}>
      {({ papers, total }) => papers.length ? (
        <>
          <ul className="grid gap-1.5 rounded-2xl bg-panel p-2 sm:grid-cols-2">{papers.map((p) => <li key={p.id} className="relative flex items-center gap-3 rounded-xl bg-sheet p-3 text-[0.8125rem] hover:bg-muted"><FileText className="size-4 shrink-0 text-soft" aria-hidden /><span className="min-w-0 flex-1 leading-snug">{p.bytes > 0 ? <a href={`/api/papers/${p.id}/file`} target="_blank" rel="noreferrer" className="ring-focus block truncate rounded-sm font-medium after:absolute after:inset-0">{PAPER[p.kind] ?? p.kind}</a> : <span className="block font-medium">{PAPER[p.kind] ?? p.kind}</span>}<span className="figure block truncate text-xs text-soft">{p.shipment}, {when(p.at)}{p.bytes > 0 && `, ${bytes(p.bytes)}`}</span></span><StateTag of={PAPER_STATE} value={p.state} /></li>)}</ul>
          {total > papers.length && <Button className="mt-3" variant="outline" nativeButton={false} render={<Link href={`/app/documents?customer=${id}`} />}>All {count(total)} papers</Button>}
        </>
      ) : <p className="rounded-2xl bg-panel p-5 text-[0.8125rem] text-soft">No paper so far.</p>}
    </Load>
  );
}
function Places({ file }: { file: CustomerFile }) {
  return <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{file.sites.map((s) => <li key={s.id}><Card className={cn("h-full rounded-2xl bg-panel p-4 text-[0.8125rem]")}><span aria-hidden className="grid size-8 place-items-center rounded-lg bg-sheet"><MapPin className="size-4" /></span><p className="mt-3 text-sm font-medium">{s.name}, {s.city}</p><p className="mt-0.5 text-soft">{s.address || "no address yet"}</p><p className="figure mt-2 text-soft">Open {s.opens} to {s.closes}</p>{s.note && <p className="mt-2">{s.note}</p>}</Card></li>)}</ul>;
}
