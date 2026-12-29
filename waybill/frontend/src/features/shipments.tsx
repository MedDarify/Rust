"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { Brand, Choices, Empty, Filter, Load, Pager, SearchField, Tag } from "@/components/shared/bits";
import { ListTable } from "@/components/shared/list-table";
import { Progress } from "@/components/shared/pieces";
import { lateness, ShipmentTag, wayOf, windowOf } from "@/components/shipment/parts";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { degrees, km, mad, plural, tons } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { clock, dayOf, today, when } from "@/lib/time";
import type { Shipment } from "@/lib/types";
import { api } from "@/store/api";

const STATES = ["", "OPEN", "PLANNED", "ROAD", "TROUBLE", "DELIVERED", "ALL", "LATE", "RISK", "LOADING", "CANCELLED", "LATE_DONE"] as const;
const SIZE = 25;

export function Shipments() {
  const can = useCan();
  const { typed, setTyped, calm } = useSearchText();
  const [state, setState] = useParam("state", "", STATES);
  const [customer, setCustomer] = useParam("customer", "");
  const [cold, setCold] = useParam("kind", "", ["", "COLD"]);
  const [page, setPage] = useParam("page", "1");
  const n = Math.max(1, Number(page) || 1);
  const q = api.useShipmentsQuery({ q: calm, state, customer, kind: cold, page: n, size: SIZE });
  const { data: customers } = api.useCustomersQuery({ size: 100 });
  const tally = (...keys: string[]) => q.data?.tallies.filter((t) => keys.includes(t.key)).reduce((s, t) => s + t.count, 0);
  const pick = (set: (v: never) => void) => (v: string) => {
    set(v as never);
    setPage("1");
  };
  const shown = [
    { value: "", label: "Active", count: tally("OPEN", "PLANNED", "LOADING", "MOVING", "RISK", "LATE") },
    { value: "OPEN", label: "Without a driver", count: tally("OPEN") },
    { value: "PLANNED", label: "Planned", count: tally("PLANNED") },
    { value: "ROAD", label: "On the road", count: tally("LOADING", "MOVING", "RISK", "LATE") },
    { value: "TROUBLE", label: "Late or at risk", count: tally("RISK", "LATE") },
    { value: "DELIVERED", label: "Delivered", count: tally("DELIVERED") },
    { value: "ALL", label: "All" },
  ];
  return (
    <Page crumbs={[{ name: "Operations" }, { name: "Shipments" }]} title="Shipments" actions={can("load") && <Button nativeButton={false} render={<Link href="/app/shipments/new" />}><Plus />New shipment</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Choices label="State" value={shown.some((s) => s.value === state) ? state : state === "LATE" || state === "RISK" ? "TROUBLE" : "ALL"} onChange={pick(setState)} options={shown} />
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          <SearchField label="Number, town, goods" value={typed} onChange={(v) => { setTyped(v); if (n > 1) setPage("1"); }} className="w-56 max-sm:w-full" />
          <Filter label="Customer" value={customer} onChange={pick(setCustomer)} all="All customers" options={(customers?.customers ?? []).map((c) => ({ value: c.id, label: c.name }))} />
          <Filter label="Kind of load" value={cold} onChange={pick(setCold)} all="Cold and dry" options={[{ value: "COLD", label: "Only cold" }]} />
        </div>
      </div>
      <Load q={q}>
        {({ shipments, total }) => (
          <>
            {shipments.length ? <Table shipments={shipments} /> : <Empty title="No shipment fits" action={(calm || customer || cold || state) && <Button variant="outline" nativeButton={false} render={<Link href="/app/shipments?state=ALL" onClick={() => setTyped("")} />}>Show all</Button>}>Try fewer filters or another word.</Empty>}
            <Pager page={n} pages={Math.ceil(total / SIZE)} onChange={(p) => { setPage(String(p)); window.scrollTo({ top: 0 }); }} />
          </>
        )}
      </Load>
    </Page>
  );
}

const Arrival = ({ s }: { s: Shipment }) => {
  const at = s.doneAt ?? s.eta;
  if (!at) return <span className="text-soft">{s.state === "CANCELLED" ? "cancelled" : windowOf(s.drop)}</span>;
  return <span className="figure"><span className="block">{dayOf(at) === today() ? clock(at) : when(at)}</span><span className={s.lateMinutes > 0 && s.state !== "CANCELLED" ? "text-xs text-bad-ink" : "text-xs text-soft"}>{s.state === "DELIVERED" && s.onTime ? "on time" : lateness(s)}</span></span>;
};

function Table({ shipments }: { shipments: Shipment[] }) {
  return (
    <ListTable
      label="Shipments"
      rows={shipments}
      href={(s) => `/app/shipments/${s.id}`}
      small={(s) => <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span>{wayOf(s)}</span><span>{s.driver || "no driver"}</span></span>}
      columns={[
        { name: "Shipment", cell: (s) => <span className="flex items-center gap-2.5"><Brand name={s.customer} color={s.color} /><span className="min-w-0 leading-snug"><span className="figure block font-medium">{s.id}</span><span className="block truncate text-xs text-soft">{s.customer}</span></span></span> },
        { name: "Way", from: "md", cell: (s) => <span className="leading-snug"><span className="block font-medium">{wayOf(s)}</span><span className="text-xs text-soft">{km(s.km)}</span></span> },
        { name: "Driver", from: "lg", cell: (s) => (s.driver ? <span className="leading-snug"><span className="block">{s.driver}</span><span className="text-xs text-soft">{s.vehicleId}</span></span> : <span className="text-soft">none yet</span>) },
        { name: "Load", from: "xl", cell: (s) => <span className="leading-snug"><span className="block">{plural(s.pallets, "pallet")}, {tons(s.kg)}</span><span className="text-xs text-soft">{s.cold ? `${s.goods}, ${degrees(s.tempSet)}` : s.goods}</span></span> },
        { name: "Progress", from: "xl", cell: (s) => <span className="grid w-36 gap-1"><Progress value={s.state === "DELIVERED" ? 1 : s.progress} tone={s.risk === "LATE" && s.state === "MOVING" ? "bad" : s.risk === "RISK" ? "warn" : s.state === "DELIVERED" ? "dark" : "brand"} /><span className="truncate text-xs text-soft">{s.state === "MOVING" ? `near ${s.near}` : s.state === "DELIVERED" ? s.drop.name : `leaves ${when(s.leavesAt)}`}</span></span> },
        { name: "Arrives", from: "md", cell: (s) => <Arrival s={s} /> },
        { name: "Price", from: "lg", right: true, cell: (s) => <span className="figure whitespace-nowrap">{mad(s.rate)}</span> },
        { name: "State", right: true, cell: (s) => <span className="inline-flex flex-wrap justify-end gap-1">{s.priority === "HIGH" && s.state !== "DELIVERED" && <Tag tone="dark">Priority</Tag>}<ShipmentTag shipment={s} /></span> },
      ]}
    />
  );
}
