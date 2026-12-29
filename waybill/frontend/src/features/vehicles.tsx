"use client";

import { Fuel, Gauge, LayoutGrid, LayoutList, Plus, Snowflake, Wrench } from "lucide-react";
import Link from "next/link";
import { ByAgent } from "@/components/agents/parts";
import { ProposalCard } from "@/components/agents/proposal";
import { Card, Choices, Empty, Figure, Figures, Load, Pager, Panel, SearchField, StateTag, Tag } from "@/components/shared/bits";
import { ListTable } from "@/components/shared/list-table";
import { Progress } from "@/components/shared/pieces";
import { Page } from "@/components/shell/page";
import { TruckMark } from "@/components/fleet/truck-mark";
import { Button } from "@/components/ui/button";
import { count, km } from "@/lib/format";
import { useCan, useParam, usePart, useSearchText } from "@/lib/hooks";
import { VEHICLE } from "@/lib/names";
import type { Vehicle, Vehicles as All } from "@/lib/types";
import { api } from "@/store/api";

export function Vehicles() {
  const can = useCan();
  const { typed, setTyped, calm } = useSearchText();
  const [state, setState] = useParam("state", "", ["", "MOVING", "READY", "SERVICE", "STOPPED", "WARNING"]);
  const [view, setView] = useParam("view", "cards", ["cards", "list"]);
  const q = api.useVehiclesQuery({ q: calm, state });
  const all = api.useVehiclesQuery({});
  const { data: asks } = api.useProposalsQuery({ kind: "FLEET", state: "WAITING", size: 3 });
  const options = [{ value: "", label: "All", count: all.data?.total }, ...(["MOVING", "READY", "SERVICE", "STOPPED"] as const).map((k) => ({ value: k, label: VEHICLE[k].name, count: tally(all.data, k) })), { value: "WARNING" as const, label: "Needs a look", count: tally(all.data, "WARNING") }] as const;
  return (
    <Page crumbs={[{ name: "Resources" }, { name: "Vehicles" }]} title="Vehicles" actions={can("fleet") && <Button nativeButton={false} render={<Link href="/app/vehicles/new" />}><Plus />Add a truck</Button>}>
      {all.data && <Numbers all={all.data} />}
      {!!asks?.proposals.length && <Panel tone="agent" className="mb-5" title={<ByAgent agent="FLEET">The Fleet Agent suggests</ByAgent>} action={<Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/app/agents/fleet" />}>Settings</Button>}><div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{asks.proposals.map((p) => <ProposalCard key={p.id} proposal={p} compact />)}</div></Panel>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Choices label="State" value={state} onChange={setState} options={[...options]} />
        <SearchField label="Truck, plate, driver" value={typed} onChange={setTyped} className="w-56 max-sm:w-full lg:ml-auto" />
        <Choices label="View" value={view} onChange={setView} options={[{ value: "cards", label: <><LayoutGrid className="size-3.5" aria-hidden />Cards</> }, { value: "list", label: <><LayoutList className="size-3.5" aria-hidden />List</> }]} />
      </div>
      <Load q={q}>{(d) => (d.vehicles.length ? <Shown key={view} vehicles={d.vehicles} cards={view === "cards"} /> : <Empty title="No truck fits">Try fewer filters or another word.</Empty>)}</Load>
    </Page>
  );
}
const tally = (d: All | undefined, key: string) => d?.tallies.find((t) => t.key === key)?.count ?? 0;

function Numbers({ all }: { all: All }) {
  const v = all.vehicles;
  const mean = (of: (x: Vehicle) => number) => (v.length ? v.reduce((n, x) => n + of(x), 0) / v.length : 0);
  return (
    <Figures>
      <Figure label="Trucks" value={count(all.total)}>{count(v.filter((x) => x.cold).length)} with a fridge trailer</Figure>
      <Figure label="On the road" value={count(tally(all, "MOVING"))}>{count(tally(all, "READY"))} are ready</Figure>
      <Figure label="Condition" value={count(mean((x) => x.health))}>of 100, the whole fleet</Figure>
      <Figure label="Driven" value={count(mean((x) => x.kmMonth))}>km for each truck in 30 days</Figure>
      <Figure label="Need a look" value={count(tally(all, "WARNING"))} chip={tally(all, "WARNING") > 0 && <Tag tone="warn">wear or battery</Tag>}>{count(tally(all, "SERVICE"))} in the workshop now</Figure>
    </Figures>
  );
}

function Shown({ vehicles, cards }: { vehicles: Vehicle[]; cards: boolean }) {
  const part = usePart(vehicles, cards ? 12 : 20);
  return (
    <>
      {cards ? <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{part.rows.map((v) => <li key={v.id}><VehicleCard v={v} /></li>)}</ul> : (
        <ListTable
          label="Trucks"
          rows={part.rows}
          href={(v) => `/app/vehicles/${v.id}`}
          small={(v) => <>{v.driver || "no driver"}, {v.near || v.home}</>}
          columns={[
            { name: "Truck", cell: (v) => <span className="flex items-center gap-3"><TruckMark color={v.color} cold={v.cold} className="h-6 w-14" /><span className="leading-snug"><span className="block font-medium">{v.id}</span><span className="block truncate text-xs text-soft">{v.make} {v.model}, {v.year}</span></span></span> },
            { name: "Plate", from: "xl", cell: (v) => <span className="figure whitespace-nowrap">{v.plate}</span> },
            { name: "Driver", from: "md", cell: (v) => v.driver || <span className="text-soft">nobody</span> },
            { name: "Now", from: "lg", cell: (v) => <span className="block leading-snug">{v.shipment || "no load"}<span className="block text-xs text-soft">{v.near && `near ${v.near}`}</span></span> },
            { name: "Fuel", from: "lg", cell: (v) => <span className="figure block w-20 text-xs">{v.fuel}%<Progress className="mt-1" value={v.fuel / 100} tone={v.fuel < 20 ? "warn" : "dark"} /></span> },
            { name: "Odometer", from: "md", right: true, cell: (v) => <span className="figure whitespace-nowrap">{km(v.odometer)}</span> },
            { name: "Service", from: "xl", right: true, cell: (v) => <span className="figure whitespace-nowrap">in {km(v.nextService)}</span> },
            { name: "State", right: true, cell: (v) => <span className="inline-flex flex-wrap justify-end gap-1">{v.warning && <Tag tone="warn" className="max-xl:hidden">{v.warning}</Tag>}<StateTag of={VEHICLE} value={v.state} /></span> },
          ]}
        />
      )}
      <Pager page={part.page} pages={part.pages} onChange={part.setPage} />
    </>
  );
}

function VehicleCard({ v }: { v: Vehicle }) {
  return (
    <article className="relative rounded-2xl bg-panel p-4 transition-colors hover:bg-well">
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h2 className="font-medium"><Link href={`/app/vehicles/${v.id}`} className="ring-focus rounded-sm after:absolute after:inset-0 after:rounded-2xl">{v.id}</Link></h2><p className="truncate text-xs text-soft">{v.make} {v.model}, {v.year}</p></div><StateTag of={VEHICLE} value={v.state} /></div>
      <TruckMark color={v.color} cold={v.cold} className="mx-auto my-4 h-20 w-full" />
      <Card className="p-3">
        <p className="flex items-center justify-between gap-2 text-[0.8125rem]"><span className="truncate font-medium">{v.driver || "No driver"}</span><span className="shrink-0 text-xs text-soft">{v.near ? `near ${v.near}` : v.home}</span></p>
        <dl className="figure mt-2.5 grid grid-cols-3 gap-2 text-xs text-soft">
          <div className="flex items-center gap-1.5"><dt><Fuel className="size-3.5" aria-label="Fuel" /></dt><dd className={v.fuel < 20 ? "text-warn-ink" : ""}>{v.fuel}%</dd></div>
          <div className="flex items-center gap-1.5"><dt><Gauge className="size-3.5" aria-label="Odometer" /></dt><dd>{count(Math.round(v.odometer / 1000))}k km</dd></div>
          <div className="flex items-center justify-end gap-1.5"><dt><Wrench className="size-3.5" aria-label="Next service" /></dt><dd>{count(Math.round(v.nextService / 1000))}k km</dd></div>
        </dl>
      </Card>
      <p className="mt-2.5 flex min-h-5 items-center gap-1.5 text-xs">{v.warning ? <span className="text-warn-ink">{v.warning}</span> : v.cold ? <span className="flex items-center gap-1.5 text-soft"><Snowflake className="size-3.5 text-[var(--c4)]" aria-hidden />{v.trailer}</span> : <span className="text-soft">{v.trailer}</span>}</p>
    </article>
  );
}
