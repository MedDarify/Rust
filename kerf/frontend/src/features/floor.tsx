"use client";

import { ArrowUpRight, CircleGauge, CirclePause, Clock3, ListOrdered, Play, Radio, Wrench } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { OeeLines } from "@/components/charts/charts";
import { ShopFloor } from "@/components/three/shop-floor";
import { BackLink } from "@/components/shared/back-link";
import { Empty, Figure, Figures, Load, PageHead, Panel, StateTag, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { MachinePicture, Progress, Ring } from "@/components/shared/pieces";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, plural, share, usd } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { KINDS, MACHINES, STEPS, TICKETS } from "@/lib/names";
import { ago, clock, length, MINUTE, shortDate } from "@/lib/time";
import type { FloorEvent, WorkCenter } from "@/lib/types";
import { api } from "@/store/api";
import { FaultForm } from "./maintenance";
import { LinkRow } from "./production";

export function FloorPage() {
  const floor = api.useFloorQuery();
  const { data: live } = api.useLiveQuery();
  const [picked, setPicked] = useParam<string>("machine", "");
  return (
    <Section part="Production">
      <Load q={floor} rows={2}>
        {({ centers }) => {
          const center = centers.find((c) => c.id === picked);
          return (
            <div className="grid gap-3 sm:gap-4">
              <div className="lift relative overflow-hidden rounded-xl bg-sheet sm:rounded-2xl">
                <ShopFloor centers={centers} picked={picked} onPick={setPicked} className="h-[26rem] sm:h-[34rem] xl:h-[40rem]" />
                <ul className="pointer-events-none absolute top-3 left-3 z-3 flex flex-wrap gap-1.5 sm:top-4 sm:left-4">{Object.entries(MACHINES).map(([k, m]) => <li key={k} className="flex h-7 items-center gap-1.5 rounded-full bg-sheet/90 px-2.5 text-xs"><span aria-hidden className="size-2 rounded-full" style={{ background: m.color }} />{m.name}<span className="figure text-soft">{centers.filter((c) => c.state === k).length}</span></li>)}</ul>
                <p className="absolute top-3 right-3 z-3 flex h-7 items-center gap-1.5 rounded-full bg-sheet/90 px-2.5 text-xs max-sm:top-auto max-sm:bottom-3 sm:top-4 sm:right-4"><span aria-hidden className={cn("size-2 rounded-full", live?.up ? "animate-blink bg-lime-deep" : "bg-warn")} />{live?.up ? "Live" : "Connecting"}</p>
                <AnimatePresence>{center && <motion.div key={center.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.25 }} className="z-4 border-t bg-sheet p-4 sm:absolute sm:right-4 sm:bottom-4 sm:w-80 sm:rounded-xl sm:border-0 sm:shadow-xl sm:shadow-black/10"><Picked c={center} /></motion.div>}</AnimatePresence>
              </div>
              <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[1fr_22rem]">
                <ul className="grid grid-cols-1 gap-3 min-[26rem]:grid-cols-2 xl:grid-cols-3">{centers.map((c) => <li key={c.id}><Machine c={c} on={c.id === picked} onPick={() => setPicked(c.id === picked ? "" : c.id)} /></li>)}</ul>
                <Panel icon={Radio} title="Happening now"><Feed events={live?.events ?? []} /></Panel>
              </div>
            </div>
          );
        }}
      </Load>
    </Section>
  );
}

function Feed({ events }: { events: FloorEvent[] }) {
  if (!events.length) return <p className="text-sm text-soft">New parts, stops and finished orders appear here as they happen.</p>;
  return (
    <ul className="max-h-[30rem] overflow-y-auto" aria-live="off">
      <AnimatePresence initial={false}>
        {events.map((e) => (
          <motion.li key={`${e.at}${e.text}`} layout="position" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="overflow-hidden border-b text-sm last:border-0">
            <p className="flex justify-between gap-3 py-2.5"><span className="min-w-0">{e.workOrderId ? <LinkRow href={`/app/work-orders/${e.workOrderId}`}>{e.text}</LinkRow> : e.text}</span><time dateTime={e.at} className="shrink-0 text-xs text-soft">{clock(e.at)}</time></p>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

const jobPart = (c: WorkCenter) => (c.job ? (c.job.good + c.job.scrap) / c.job.qty : 0);

function Machine({ c, on, onPick }: { c: WorkCenter; on: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={cn("ring-focus lift flex h-full w-full flex-col rounded-xl bg-sheet p-4 text-left hover:bg-muted", on && "ring-2 ring-ink")}>
      <span className="flex w-full items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate font-medium">{c.name}</span><span className="text-xs text-soft">{c.code}, {KINDS[c.kind]?.toLowerCase()}</span></span><StateTag of={MACHINES} value={c.state} /></span>
      <span className="mt-3 block w-full text-sm">{c.state === "DOWN" ? <span className="text-bad-ink">{c.stateNote || "No reason given"}</span> : c.job ? <><span className="block truncate">{c.job.number}, {c.job.itemName}</span><Progress value={jobPart(c)} className="mt-2" /></> : <span className="text-soft">Free for the next job</span>}</span>
      <span className="figure mt-auto pt-3 text-xs text-soft">{c.oee ? `OEE ${share(c.oee)} in 24 hours` : "Made nothing in 24 hours"}</span>
    </button>
  );
}

function Picked({ c }: { c: WorkCenter }) {
  return (
    <>
      <div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{c.name}</h2><StateTag of={MACHINES} value={c.state} /></div>
      {c.job ? (
        <div className="mt-3 flex items-center gap-3 text-sm"><Ring value={jobPart(c)} className="size-12">{share(jobPart(c))}</Ring><div className="min-w-0"><p className="truncate font-medium">{c.job.operation}</p><p className="truncate text-soft">{c.job.number}, {c.job.itemName}</p><p className="text-xs text-soft">{count(c.job.good)} of {count(c.job.qty)} made by {c.job.operator}</p></div></div>
      ) : <p className="mt-2 text-sm text-soft">{c.state === "DOWN" ? c.stateNote || "No reason given" : "Free for the next job."}</p>}
      <div className="mt-4 flex flex-wrap gap-2"><StateButton c={c} /><Button variant="outline" nativeButton={false} render={<Link href={`/app/work-centers/${c.id}`} />}>Open<ArrowUpRight /></Button></div>
    </>
  );
}

const REASONS = ["Tool change", "Waiting for material", "Fixture setup", "Program check", "Coolant refill", "Spindle warm-up fault"];
function StateButton({ c, size }: { c: WorkCenter; size?: "lg" }) {
  const can = useCan();
  const [stopping, setStopping] = useState(false);
  const [save, { isLoading, error }] = api.useSetStateMutation();
  const { values, set, text } = useForm({ reason: "" });
  if (!can("floor", "edit")) return null;
  if (c.state === "DOWN") return <Button size={size} disabled={isLoading} onClick={() => act(save({ id: c.id, state: "IDLE", reason: "" }), `${c.name} works again`)}><Play />Works again</Button>;
  return (
    <>
      <Button size={size} variant="outline" onClick={() => setStopping(true)}><CirclePause />It stopped</Button>
      {stopping && (
        <FormDialog open onClose={() => setStopping(false)} title={`${c.name} stopped`} note="The job on it waits. The time counts against its OEE." submit="Mark as stopped" busy={isLoading} error={otherError(error, ["reason"])} onSubmit={async () => { if ("data" in (await save({ id: c.id, state: "DOWN", reason: values.reason }))) setStopping(false); }}>
          <TextField label="Why" maxLength={120} autoFocus error={errorOf(error, "reason")} {...text("reason")} />
          <div className="flex flex-wrap gap-1.5">{REASONS.map((r) => <Button key={r} type="button" size="sm" variant={values.reason === r ? "default" : "secondary"} onClick={() => set("reason", r)}>{r}</Button>)}</div>
        </FormDialog>
      )}
    </>
  );
}

export function WorkCenterPage({ id }: { id: string }) {
  const q = api.useCenterQuery(id);
  const can = useCan();
  const now = useNow();
  api.useLiveQuery();
  const [fault, setFault] = useState(false);
  return (
    <>
      <BackLink href="/app/production/floor">Shop floor</BackLink>
      <Load q={q}>
        {({ center: c, queue, downtimes, tickets, days }) => {
          const waiting = queue.filter((o) => o.status !== "RUNNING");
          const load = queue.reduce((n, o) => n + Math.max(0, o.plannedMinutes * (1 - (o.good + o.scrap) / o.qty)), 0);
          const lost = downtimes.reduce((n, d) => n + d.minutes, 0);
          return (
            <>
              <PageHead title={<span className="flex flex-wrap items-center gap-3">{c.name}<StateTag of={MACHINES} value={c.state} /></span>} note={`${c.code}, ${KINDS[c.kind]?.toLowerCase()}, ${usd(c.hourlyRate)} an hour`}>
                <StateButton c={c} size="lg" />
                {can("floor", "edit") && <Button size="lg" variant="outline" onClick={() => setFault(true)}><Wrench />Report a fault</Button>}
              </PageHead>
              <div className="grid gap-3 sm:gap-4 xl:grid-cols-[22rem_1fr]">
                <div className="lift flex flex-col rounded-xl bg-sheet p-4 sm:rounded-2xl">
                  <MachinePicture kind={c.kind} className="h-52" sizes="400px" />
                  <div className="px-1 pt-4 text-sm">
                    {c.job ? (
                      <><p className="text-soft">Working on</p><p className="mt-1 text-base font-semibold"><LinkRow href={`/app/work-orders/${c.job.workOrderId}`}>{c.job.number}</LinkRow></p><p className="text-soft">{c.job.operation} of {c.job.itemName}, {c.job.operator}</p><Progress value={jobPart(c)} className="mt-3" /><p className="figure mt-1.5 text-xs text-soft">{count(c.job.good)} good{c.job.scrap ? `, ${count(c.job.scrap)} scrap` : ""}, of {count(c.job.qty)}</p></>
                    ) : c.state === "DOWN" ? <><p className="font-semibold text-bad-ink">{c.stateNote || "No reason given"}</p><p className="mt-1 text-soft">{now ? `Stands still for ${length(now - Date.parse(c.stateSince))}` : ""}</p></> : <p className="text-soft">Free for the next job{now ? `, for ${length(now - Date.parse(c.stateSince))} now` : ""}.</p>}
                  </div>
                </div>
                <div className="grid min-w-0 content-start gap-3 sm:gap-4">
                  <Figures className="xl:grid-cols-3">
                    <Figure icon={CircleGauge} label="OEE" value={share(c.oee)}>last 24 hours</Figure>
                    <Figure icon={Clock3} label="Work ahead" value={length(load * MINUTE)}>{plural(waiting.length, "job waits", "jobs wait")}</Figure>
                    <Figure icon={CirclePause} label="Last 12 stops" value={length(lost * MINUTE)}>{usd(Math.round((lost / 60) * c.hourlyRate / 100) * 100)} of machine time</Figure>
                  </Figures>
                  <Panel icon={CircleGauge} title="Last 30 days"><OeeLines days={days} className="h-52" /></Panel>
                </div>
              </div>
              <div className="mt-3 grid items-start gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-[1fr_22rem]">
                <div className="min-w-0">
                  <h2 className="mb-3 flex items-center gap-2 font-semibold"><ListOrdered className="size-4.5" aria-hidden />Next jobs</h2>
                  {queue.length ? (
                    <ListTable
                      label="Next jobs" rows={queue} href={can("production") ? (o) => `/app/work-orders/${o.workOrderId}` : undefined}
                      small={(o) => `${shortDate(o.plannedStart)}, ${clock(o.plannedStart)}`}
                      columns={[
                        { name: "Job", cell: (o) => <><span className="block font-medium">{o.number}</span><span className="block truncate text-soft">{o.name}, {plural(o.qty, "piece")} of {o.itemName}</span></> },
                        { name: "Start", from: "md", cell: (o) => `${shortDate(o.plannedStart)}, ${clock(o.plannedStart)}` },
                        { name: "Time", from: "lg", cell: (o) => length(o.plannedMinutes * MINUTE) },
                        { name: "State", right: true, cell: (o) => <StateTag of={STEPS} value={o.status} /> },
                      ]}
                    />
                  ) : <Empty title="Nothing is planned here">Planned work orders appear by themselves.</Empty>}
                </div>
                <div className="grid min-w-0 gap-3 sm:gap-4">
                  <Panel icon={CirclePause} title="Stops">{downtimes.length ? <ul className="text-sm">{downtimes.slice(0, 7).map((d) => <li key={d.id} className="flex items-baseline justify-between gap-3 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span className="min-w-0">{d.reason}<span className="block text-xs text-soft">{ago(d.from)}</span></span>{d.to ? <span className="figure shrink-0 font-medium">{length(d.minutes * MINUTE)}</span> : <Tag tone="bad">Now</Tag>}</li>)}</ul> : <p className="text-sm text-soft">It has not stopped yet.</p>}</Panel>
                  <Panel icon={Wrench} title="Repairs">{tickets.length ? <ul className="text-sm">{tickets.map((t) => <li key={t.id} className="flex items-start justify-between gap-3 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span className="min-w-0"><span className="font-medium">{t.number}</span> {t.title}<span className="block text-xs text-soft">{ago(t.openedAt)}</span></span><StateTag of={TICKETS} value={t.status} /></li>)}</ul> : <p className="text-sm text-soft">Nothing was repaired yet.</p>}</Panel>
                </div>
              </div>
              {fault && <FaultForm centerId={c.id} onClose={() => setFault(false)} />}
            </>
          );
        }}
      </Load>
    </>
  );
}
