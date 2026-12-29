"use client";

import { Ban, CalendarPlus, Check, Ellipsis, Play, Repeat2, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ByAgent } from "@/components/agents/parts";
import { ProposalCard } from "@/components/agents/proposal";
import { DayBars } from "@/components/charts/charts";
import { Checks, HandOverDialog, ServiceDialog } from "@/components/fleet/parts";
import { Card, Empty, Load, Pair, Panel, PersonMark, Row, StateTag, Tag, Tile } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { Progress } from "@/components/shared/pieces";
import { Page } from "@/components/shell/page";
import { TruckView } from "@/components/three/truck-view";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { act } from "@/lib/act";
import { count, km, mad, plural } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { SERVICE, VEHICLE } from "@/lib/names";
import { date, when } from "@/lib/time";
import type { Forecast, Service, VehicleFile } from "@/lib/types";
import { api } from "@/store/api";

export function VehiclePage({ id }: { id: string }) {
  const q = api.useVehicleQuery(id);
  return q.data ? <File file={q.data} /> : <Page crumbs={[{ name: "Vehicles", href: "/app/vehicles" }, { name: id }]} title={id}><Load q={q}>{() => null}</Load></Page>;
}

const KIND: Record<string, string> = { "Regular service": "SERVICE", Tyres: "TYRES", "Brake pads": "BRAKES" };
function File({ file }: { file: VehicleFile }) {
  const v = file.vehicle;
  const can = useCan();
  const [open, setOpen] = useState<"" | "hand" | "stop" | string>("");
  const [setState, { isLoading }] = api.useSetVehicleMutation();
  const { data: asks } = api.useProposalsQuery({ q: v.id, kind: "FLEET", state: "WAITING", size: 6 });
  const mine = asks?.proposals.filter((p) => p.vehicle === v.id) ?? [];
  const work = file.hours.filter((h) => h.value > 0);
  const mean = work.length ? work.reduce((n, h) => n + h.value, 0) / work.length : 0;
  const spent = file.services.filter((s) => s.state === "DONE").reduce((n, s) => n + s.cost, 0);
  const put = (state: string, done: string) => act(setState({ id: v.id, state }), done);
  return (
    <Page
      crumbs={[{ name: "Vehicles", href: "/app/vehicles" }, { name: v.id }]}
      title={`${v.make} ${v.model}`}
      tag={<><Tag className="figure">{v.id}</Tag><StateTag of={VEHICLE} value={v.state} /></>}
      actions={can("fleet") && (
        <>
          <Button variant="outline" onClick={() => setOpen("hand")}><Repeat2 />Hand over</Button>
          {v.state === "STOPPED" || v.state === "SERVICE" ? <Button disabled={isLoading} onClick={() => put("READY", `${v.id} is ready again`)}><Play />Back on the road</Button> : <Button onClick={() => setOpen("SERVICE")}><CalendarPlus />Plan the workshop</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More" />}><Ellipsis /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {v.state === "READY" && <DropdownMenuItem onClick={() => put("SERVICE", `${v.id} is in the workshop`)}><Wrench />Send to the workshop now</DropdownMenuItem>}
              {(v.state === "STOPPED" || v.state === "SERVICE") && <DropdownMenuItem onClick={() => setOpen("SERVICE")}><CalendarPlus />Plan the workshop</DropdownMenuItem>}
              <DropdownMenuItem variant="destructive" disabled={v.state === "MOVING" || v.state === "STOPPED"} onClick={() => setOpen("stop")}><Ban />{v.state === "MOVING" ? "On the road, cannot stop" : "Stop this truck"}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          <Panel className="grid items-center gap-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <TruckView label={`${v.make} ${v.model}, ${v.id}`} color={v.color} cold={v.cold} moving={v.state === "MOVING"} className="h-64" />
            <dl className="self-center">
              <Row label="Driver">{v.driver ? <Link href={`/app/drivers/${v.driverId}`} className="inline-flex items-center gap-2 underline underline-offset-4"><PersonMark name={v.driver} className="size-6 text-[0.625rem]" />{v.driver}</Link> : "nobody"}</Row>
              <Row label="Now">{v.shipment ? <><Link href={`/app/shipments/${v.shipment}`} className="underline underline-offset-4">{v.shipment}</Link>, near {v.near}</> : v.near ? `near ${v.near}` : v.home}</Row>
              <Row label="Plate"><span className="figure">{v.plate}</span></Row>
              <Row label="Vehicle number"><span className="figure">{v.vin}</span></Row>
              <Row label="Built">{v.year}</Row>
              <Row label="Trailer">{v.trailer}</Row>
              <Row label="Home">{v.home}</Row>
            </dl>
          </Panel>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 [&_.thin]:text-[1.625rem] [&_.thin]:leading-8">
            <Tile label="Odometer" value={count(v.odometer)}>km</Tile>
            <Tile label="Fuel" value={`${v.fuel}%`}>about {km(Math.round((v.fuel * 9.5) / 10) * 10)} far</Tile>
            <Tile label="In 30 days" value={count(v.kmMonth)}>km</Tile>
            <Tile label="Engine hours" value={count(v.engineHours)}>since it was new</Tile>
            <Tile label="Next service" value={count(v.nextService)}>km from now</Tile>
          </dl>
          <DayBars title="Hours on the road" note={work.length ? `${count(mean, 1)} hours on a working day` : "Not driven in the last days"} days={file.hours} unit="h" goal={{ value: 9, name: "9 h" }} />
          <Services rows={file.services} spent={spent} may={can("fleet")} />
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <Panel tone="agent" title={<ByAgent agent="FLEET">What wears out next</ByAgent>}>
            {mine.length > 0 && <div className="mb-3 grid gap-2">{mine.slice(0, 2).map((p) => <ProposalCard key={p.id} proposal={p} />)}</div>}
            <ul className="grid gap-2">{file.forecast.map((f) => <Wear key={f.part} f={f} onPlan={can("fleet") ? () => setOpen(KIND[f.part] ?? "CHECK") : undefined} />)}</ul>
          </Panel>
          <Panel title="Condition" action={<span className="figure pt-1 text-[0.8125rem] text-soft">{v.health} of 100</span>}><Card className="py-1"><Checks checks={file.checks} /></Card></Panel>
        </div>
      </div>
      {open === "hand" && <HandOverDialog vehicle={v} onClose={() => setOpen("")} />}
      {open in SERVICE && <ServiceDialog vehicle={v} kind={open} onClose={() => setOpen("")} />}
      <Confirm open={open === "stop"} onClose={() => setOpen("")} title={`Stop ${v.id}?`} action="Stop the truck" busy={isLoading} onConfirm={async () => { if (await put("STOPPED", `${v.id} is stopped`)) setOpen(""); }}>It gets no load until you put it back on the road. {v.driver && `${v.driver} cannot work with it either.`}</Confirm>
    </Page>
  );
}

function Wear({ f, onPlan }: { f: Forecast; onPlan?: () => void }) {
  const soon = f.days < 14 || f.worn >= f.limit;
  return (
    <li className="rounded-xl bg-sheet p-3.5">
      <p className="flex justify-between gap-2 text-sm font-medium"><span>{f.part}</span><span className={`figure ${soon ? "text-warn-ink" : ""}`}>{f.days <= 0 ? "now" : `in ${plural(f.days, "day")}`}</span></p>
      <div className="relative mt-2"><Progress value={f.worn / 100} tone={soon ? "warn" : "dark"} />{f.limit < 100 && <span aria-hidden className="absolute -top-0.5 h-2.5 w-0.5 rounded-full bg-ink/60" style={{ left: `${f.limit}%` }} />}</div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-soft"><span className="figure">{f.worn}% used, {km(f.km)} left, about {mad(f.cost)}</span>{f.planned ? <Tag tone="good" icon={Check}>Planned</Tag> : onPlan && <Button variant="outline" size="xs" onClick={onPlan}>Plan it</Button>}</div>
    </li>
  );
}

function Services({ rows, spent, may }: { rows: Service[]; spent: number; may: boolean }) {
  const [close, { isLoading }] = api.useCloseServiceMutation();
  return (
    <Panel title="Workshop" note={spent ? `${mad(spent)} spent so far` : undefined}>
      {rows.length ? (
        <ul className="grid gap-1.5">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-sheet px-3.5 py-3 text-[0.8125rem]">
              <span aria-hidden className={`grid size-7 place-items-center rounded-lg ${s.state === "PLANNED" ? "bg-tint text-brand-ink" : "bg-panel text-soft"}`}><Wrench className="size-3.5" /></span>
              <span className="min-w-40 flex-1 leading-snug"><span className="block font-medium">{SERVICE[s.kind] ?? s.kind}</span><span className="block text-xs text-soft">{s.workshop}{s.note && s.note !== SERVICE[s.kind] ? `, ${s.note}` : ""}</span></span>
              <Pair label={s.state === "PLANNED" ? "Planned" : "Done"}>{s.state === "PLANNED" ? when(s.at) : date(s.at)}</Pair>
              <span className="figure w-24 text-right">{s.state === "PLANNED" && "about "}{mad(s.cost)}</span>
              {s.state === "PLANNED" && may && <Button size="sm" variant="outline" disabled={isLoading} onClick={() => act(close(s.id), "Done. The wear starts again from zero.")}><Check />Done</Button>}
            </li>
          ))}
        </ul>
      ) : <Empty title="Never in the workshop" className="py-6" />}
    </Panel>
  );
}
