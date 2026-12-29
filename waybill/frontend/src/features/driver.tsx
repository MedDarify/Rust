"use client";

import { ArrowUpRight, Mail, MessageSquare, Pencil, Phone, Plus, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ByAgent } from "@/components/agents/parts";
import { ProposalCard } from "@/components/agents/proposal";
import { DayBars } from "@/components/charts/charts";
import { Checks, NextLoadDialog } from "@/components/fleet/parts";
import { MessageDialog } from "@/components/inbox/message";
import { Brand, Card, Empty, Figure, Figures, Load, Pair, Panel, PersonMark, Row, StateTag, Tag } from "@/components/shared/bits";
import { Progress } from "@/components/shared/pieces";
import { lateness, ShipmentTag, WayStrip, wayOf, windowOf } from "@/components/shipment/parts";
import { Page } from "@/components/shell/page";
import { TruckView } from "@/components/three/truck-view";
import { Button } from "@/components/ui/button";
import { count, km, plural, share } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { DRIVER } from "@/lib/names";
import { date, when } from "@/lib/time";
import type { DriverFile } from "@/lib/types";
import { api } from "@/store/api";
import { DriverDialog } from "./driver-form";

export function DriverPage({ id }: { id: string }) {
  const q = api.useDriverQuery(id);
  return q.data ? <File file={q.data} /> : <Page crumbs={[{ name: "Drivers", href: "/app/drivers" }, { name: id }]} title="Driver"><Load q={q}>{() => null}</Load></Page>;
}

function File({ file }: { file: DriverFile }) {
  const { driver: d, vehicle: v } = file;
  const can = useCan();
  const [open, setOpen] = useState<"" | "load" | "message" | "edit">("");
  const { data: past } = api.useShipmentsQuery({ driver: d.id, state: "DELIVERED", size: 6 });
  const { data: next } = api.useShipmentsQuery({ driver: d.id, size: 6 });
  const { data: asks } = api.useProposalsQuery({ driver: d.id, state: "WAITING", size: 4 });
  const mine = asks?.proposals.filter((p) => p.driverId === d.id) ?? [];
  const coming = next?.shipments.filter((s) => s.id !== d.shipment) ?? [];
  return (
    <Page
      crumbs={[{ name: "Drivers", href: "/app/drivers" }, { name: d.id }]}
      title={<span className="flex items-center gap-3.5"><PersonMark name={d.name} className="size-12 text-base" />{d.name}</span>}
      tag={<StateTag of={DRIVER} value={d.state} />}
      actions={<>{can("message") && <Button variant="outline" onClick={() => setOpen("message")}><MessageSquare />Message</Button>}{can("fleet") && <Button variant="outline" onClick={() => setOpen("edit")}><Pencil />Edit</Button>}{can("load") && <Button onClick={() => setOpen("load")}><Plus />Give a load</Button>}</>}
    >
      <Figures>
        <Figure label="On time" value={d.trips ? share(d.onTime, 1) : "none yet"}>{plural(d.trips, "trip")} in 30 days</Figure>
        <Figure label="Rating" value={<span className="flex items-center gap-2">{d.rating.toFixed(1)}<Star className="size-5 fill-lime text-lime" aria-hidden /></span>}>of 5</Figure>
        <Figure label="Driven today" value={`${count(d.hoursToday, 1)} h`}>{count(Math.max(0, 9 - d.hoursToday), 1)} h left of 9</Figure>
        <Figure label="This week" value={`${count(d.hoursWeek, 1)} h`} chip={d.hoursWeek > 48 && <Tag tone="warn">rest soon</Tag>}>of 56 h at most</Figure>
        <Figure label="In 30 days" value={count(d.kmMonth)}>km</Figure>
      </Figures>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          {d.shipment ? <Now id={d.shipment} /> : (
            <Panel title={d.state === "OFF" ? "Not at work" : "No load right now"} action={can("load") && d.state !== "OFF" && <Button size="sm" variant="outline" onClick={() => setOpen("load")}>Find one</Button>}><p className="-mt-2 text-[0.8125rem] text-soft">{d.near ? `Near ${d.near}.` : ""} {coming[0] ? `Leaves with ${coming[0].id} ${when(coming[0].leavesAt)}.` : "Nothing is planned either."}</p></Panel>
          )}
          <DayBars title="Driving hours" note="Our limit is 9 hours a day" days={file.hours} unit="h" goal={{ value: 9, name: "9 h" }} />
          <div className="grid gap-4 md:grid-cols-2">
            <Panel title="Next loads">{coming.length ? <Loads rows={coming.slice(0, 5).map((s) => ({ id: s.id, name: wayOf(s), sub: `${s.id}, leaves ${when(s.leavesAt)}`, customer: s.customer, color: s.color, tag: <ShipmentTag shipment={s} /> }))} /> : <p className="-mt-1 text-[0.8125rem] text-soft">Nothing is planned.</p>}</Panel>
            <Panel title="Last deliveries" action={<Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/app/shipments?state=DELIVERED&q=${encodeURIComponent(d.name)}`} />}>All</Button>}>{past?.shipments.length ? <Loads rows={past.shipments.slice(0, 5).map((s) => ({ id: s.id, name: wayOf(s), sub: `${s.id}, ${when(s.doneAt ?? s.drop.to)}`, customer: s.customer, color: s.color, tag: s.onTime ? <Tag tone="good">on time</Tag> : <Tag tone="warn">{lateness(s)}</Tag> }))} /> : <p className="-mt-1 text-[0.8125rem] text-soft">None so far.</p>}</Panel>
          </div>
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <Panel tone="agent" title={<ByAgent agent="FLEET" />}>
            <p className="-mt-1 text-[0.9375rem] leading-snug">{file.tip}</p>
            {mine.length > 0 && <div className="mt-3 grid gap-2">{mine.slice(0, 2).map((p) => <ProposalCard key={p.id} proposal={p} compact />)}</div>}
          </Panel>
          {v ? (
            <Panel title={`${v.make} ${v.model}`} note={`${v.id}, ${v.trailer}`} action={<Button variant="ghost" size="icon-sm" nativeButton={false} aria-label={`Open truck ${v.id}`} render={<Link href={`/app/vehicles/${v.id}`} />}><ArrowUpRight /></Button>}>
              <TruckView label={`Truck ${v.id}`} color={v.color} cold={v.cold} moving={v.state === "MOVING"} className="h-44" />
              <dl className="mt-3 grid grid-cols-3 gap-3"><Pair label="Fuel">{v.fuel}%<Progress className="mt-1.5" value={v.fuel / 100} tone={v.fuel < 20 ? "warn" : "dark"} /></Pair><Pair label="Condition">{v.health} of 100</Pair><Pair label="Next service">in {km(v.nextService)}</Pair></dl>
            </Panel>
          ) : <Empty title="No truck" className="bg-panel">{d.name.split(" ")[0]} can take a load as soon as there is a truck.</Empty>}
          <Panel title="Papers"><Card className="py-1"><Checks checks={file.checks} /></Card></Panel>
          <Panel title="Contact">
            <Card className="py-1">
              <dl>
                <Row label="Phone"><a className="inline-flex items-center gap-1.5 underline underline-offset-4" href={`tel:${d.phone.replace(/\s/g, "")}`}><Phone className="size-3.5" aria-hidden />{d.phone}</a></Row>
                {d.email && <Row label="Email"><a className="inline-flex items-center gap-1.5 underline underline-offset-4" href={`mailto:${d.email}`}><Mail className="size-3.5" aria-hidden />{d.email}</a></Row>}
                <Row label="Home">{d.home}</Row>
                <Row label="Licence">{d.licence}</Row>
                <Row label="With us since">{date(d.since)}</Row>
                {d.note && <Row label="Note">{d.note}</Row>}
              </dl>
            </Card>
          </Panel>
        </div>
      </div>
      {open === "load" && <NextLoadDialog driver={d} onClose={() => setOpen("")} />}
      {open === "message" && <MessageDialog to={{ kind: "DRIVER", driverId: d.id, name: d.name, company: "Driver", shipment: d.shipment }} onClose={() => setOpen("")} />}
      {open === "edit" && <DriverDialog driver={d} onClose={() => setOpen("")} />}
    </Page>
  );
}

function Now({ id }: { id: string }) {
  const { data } = api.useShipmentQuery(id);
  const { data: detour } = api.useDetourQuery(id, { skip: !data || data.shipment.lateMinutes <= 0 || data.shipment.state !== "MOVING" });
  if (!data) return <Panel title={id} />;
  const s = data.shipment;
  return (
    <Panel title={<span className="flex flex-wrap items-center gap-2"><Link href={`/app/shipments/${s.id}`} className="ring-focus rounded-sm underline-offset-4 hover:underline">{wayOf(s)}</Link><ShipmentTag shipment={s} /></span>} note={`${s.id} for ${s.customer}, ${plural(s.pallets, "pallet")}`} action={<p className="text-right text-[0.8125rem]"><span className="text-soft">Arrives </span><span className={s.lateMinutes > 0 ? "font-medium text-bad-ink" : "font-medium"}>{s.eta ? when(s.eta) : "unknown"}</span><span className="block text-xs text-soft">window {windowOf(s.drop)}</span></p>}>
      <WayStrip shipment={s} legs={data.legs} detour={detour} />
    </Panel>
  );
}
export function Loads({ rows }: { rows: { id: string; name: string; sub: string; customer: string; color: string; tag: React.ReactNode }[] }) {
  return <ul className="grid gap-1">{rows.map((r) => <li key={r.id} className="relative flex items-center gap-2.5 rounded-xl bg-sheet px-3 py-2.5 text-[0.8125rem] hover:bg-muted"><Brand name={r.customer} color={r.color} /><span className="min-w-0 flex-1 leading-snug"><Link href={`/app/shipments/${r.id}`} className="ring-focus block truncate rounded-sm font-medium after:absolute after:inset-0">{r.name}</Link><span className="figure block truncate text-xs text-soft">{r.sub}</span></span>{r.tag}</li>)}</ul>;
}
