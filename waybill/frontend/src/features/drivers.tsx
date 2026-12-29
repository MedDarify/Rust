"use client";

import { Plus, Snowflake, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Choices, Empty, Figure, Figures, Load, Pager, Person, SearchField, StateTag, Tag } from "@/components/shared/bits";
import { ListTable } from "@/components/shared/list-table";
import { Progress } from "@/components/shared/pieces";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { count, km, share } from "@/lib/format";
import { useCan, useParam, usePart, useSearchText } from "@/lib/hooks";
import { DRIVER } from "@/lib/names";
import type { Driver, Drivers as All } from "@/lib/types";
import { api } from "@/store/api";

const SIZE = 20;
const WEEK = 56;
export function Drivers() {
  const can = useCan();
  const { typed, setTyped, calm } = useSearchText();
  const [state, setState] = useParam("state", "", ["", "DRIVING", "READY", "RESTING", "OFF", "WARNING"]);
  const q = api.useDriversQuery({ q: calm, state });
  const all = api.useDriversQuery({});
  return (
    <Page crumbs={[{ name: "Resources" }, { name: "Drivers" }]} title="Drivers" actions={can("fleet") && <Button nativeButton={false} render={<Link href="/app/drivers/new" />}><Plus />Add a driver</Button>}>
      {all.data && <Numbers all={all.data} />}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Choices label="State" value={state} onChange={setState} options={[{ value: "", label: "All", count: all.data?.total }, ...(["DRIVING", "READY", "RESTING", "OFF"] as const).map((k) => ({ value: k, label: DRIVER[k].name, count: tally(all.data, k) })), { value: "WARNING", label: "Papers run out", count: tally(all.data, "WARNING") }]} />
        <SearchField label="Name, town, truck" value={typed} onChange={setTyped} className="w-60 max-sm:w-full lg:ml-auto" />
      </div>
      <Load q={q}>{(d) => (d.drivers.length ? <Table drivers={d.drivers} /> : <Empty title="No driver fits">Try fewer filters or another word.</Empty>)}</Load>
    </Page>
  );
}
const tally = (d: All | undefined, key: string) => d?.tallies.find((t) => t.key === key)?.count ?? 0;

function Numbers({ all }: { all: All }) {
  const d = all.drivers;
  const working = d.filter((x) => x.trips > 0);
  const trips = working.reduce((n, x) => n + x.trips, 0);
  const inTime = working.reduce((n, x) => n + x.trips * x.onTime, 0) / (trips || 1);
  const full = d.filter((x) => x.hoursWeek > WEEK - 8).length;
  return (
    <Figures>
      <Figure label="Drivers" value={count(all.total)}>{count(d.filter((x) => x.cold).length)} may pull a fridge trailer</Figure>
      <Figure label="On the road" value={count(tally(all, "DRIVING"))}>{count(tally(all, "READY"))} are ready for a load</Figure>
      <Figure label="On time" value={share(inTime, 1)}>{count(trips)} trips in 30 days</Figure>
      <Figure label="Near the weekly limit" value={count(full)} chip={full > 0 && <Tag tone="warn">rest soon</Tag>}>more than {WEEK - 8} of {WEEK} hours</Figure>
    </Figures>
  );
}

function Table({ drivers }: { drivers: Driver[] }) {
  const part = usePart(drivers, SIZE);
  return (
    <>
      <ListTable
        label="Drivers"
        rows={part.rows}
        href={(d) => `/app/drivers/${d.id}`}
        small={(d) => <>{d.vehicleId || "no truck"}, {d.near || d.home}</>}
        columns={[
          { name: "Driver", cell: (d) => <Person name={d.name} sub={`${d.id}, from ${d.home}`} /> },
          { name: "Truck", from: "md", cell: (d) => (d.vehicleId ? <span className="block leading-snug"><span className="flex items-center gap-1.5">{d.vehicleId}{d.cold && <Snowflake className="size-3.5 text-[var(--c4)]" aria-label="may pull a fridge trailer" />}</span><span className="text-xs text-soft">{d.vehicle}</span></span> : <span className="text-soft">no truck</span>) },
          { name: "Now", from: "lg", cell: (d) => <span className="block leading-snug"><span className="block">{d.shipment || (d.state === "OFF" ? "off" : "no load")}</span><span className="text-xs text-soft">{d.near && `near ${d.near}`}</span></span> },
          { name: "Hours this week", from: "lg", cell: (d) => <span className="figure block w-32"><span className="text-xs"><span className="font-medium">{count(d.hoursWeek, 1)}</span><span className="text-soft"> of {WEEK} h</span></span><Progress className="mt-1" value={d.hoursWeek / WEEK} tone={d.hoursWeek > WEEK - 8 ? "warn" : "dark"} /></span> },
          { name: "On time", from: "md", right: true, cell: (d) => <span className="figure">{d.trips ? share(d.onTime) : "none yet"}</span> },
          { name: "30 days", from: "xl", right: true, cell: (d) => <span className="figure block leading-snug"><span className="block">{d.trips} trips</span><span className="text-xs text-soft">{km(Math.round(d.kmMonth))}</span></span> },
          { name: "State", right: true, cell: (d) => <span className="inline-flex flex-wrap items-center justify-end gap-1">{d.warning && <Tag tone="warn" icon={TriangleAlert} className="max-xl:hidden">{d.warning}</Tag>}<StateTag of={DRIVER} value={d.state} /></span> },
        ]}
      />
      <Pager page={part.page} pages={part.pages} onChange={part.setPage} />
    </>
  );
}
