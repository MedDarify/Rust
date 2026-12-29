"use client";

import { CalendarOff, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { ClinicRadar, clinicColor, Columns } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { Change, Empty, Figure, Figures, Filter, Load, PageHead, Panel, Person, StateTag } from "@/components/shared/bits";
import { MonthPick } from "@/components/shared/clinic";
import { errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { VisitSheet } from "@/components/shared/visit-sheet";
import { Section } from "@/components/shell/section";
import { ClinicView } from "@/components/three/clinic-view";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { change, count, minutes, plural, share, usdShort } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { ROOMS, VISITS } from "@/lib/names";
import { addDays, clock, dayFull, length, minuteInput, minuteOfInput, minuteText, monthName, today } from "@/lib/time";
import type { Clinic, ClinicFile, ClinicNumbers, Locations } from "@/lib/types";
import { api } from "@/store/api";

export function Clinics() {
  const [month, setMonth] = useParam("month", "");
  const q = api.useLocationsQuery(month);
  return (
    <Load q={q}>{(d) => <Compare d={d} month={month} setMonth={setMonth} />}</Load>
  );
}
function Compare({ d, month, setMonth }: { d: Locations; month: string; setMonth: (m: string) => void }) {
  const clinics = api.useClinicsQuery().data?.clinics ?? [];
  const numbers = (id: string) => d.pulse?.clinics.find((c) => c.clinicId === id);
  const before = (id: string) => d.pulse?.before.find((c) => c.clinicId === id);
  const money = (id: string) => { const own = d.money?.cells.filter((c) => c.clinicId === id) ?? []; const sum = (k: "allowed" | "paid" | "denied") => own.reduce((n, c) => n + c[k], 0); return { allowed: sum("allowed"), paid: sum("paid"), denied: sum("denied") }; };
  const rows = clinics.filter((c) => numbers(c.id)).map((c) => ({ ...c, n: numbers(c.id)!, b: before(c.id), m: money(c.id) }));
  const slow = [...rows].sort((a, b) => b.n.wait - a.n.wait);
  const [left, setLeft] = useParam("a", slow[0]?.id ?? "");
  const [right, setRight] = useParam("b", slow[slow.length - 1]?.id ?? "");
  const pair = [left, right].map((id) => rows.find((r) => r.id === id)).filter((r) => !!r);
  const topWait = Math.max(30, ...rows.map((r) => r.n.wait));
  const spokes: [string, (r: (typeof rows)[number]) => number, (r: (typeof rows)[number]) => string][] = [
    ["Short waits", (r) => 1 - r.n.wait / topWait, (r) => minutes(r.n.wait)],
    ["On time", (r) => r.n.onTime, (r) => share(r.n.onTime)],
    ["Patients come", (r) => Math.max(0, 1 - (r.n.noShows / (r.n.booked || 1)) * 5), (r) => share(1 - r.n.noShows / (r.n.booked || 1))],
    ["Rooms in use", (r) => Math.min(1, r.n.roomUse * 3), (r) => share(r.n.roomUse)],
    ...(d.money ? [["Collected", (r: (typeof rows)[number]) => (r.m.allowed ? r.m.paid / r.m.allowed : 0), (r: (typeof rows)[number]) => share(r.m.paid / (r.m.allowed || 1))] as [string, (r: (typeof rows)[number]) => number, (r: (typeof rows)[number]) => string]] : []),
  ];
  const worst = slow[0];
  return (
    <Section part="Clinics" title={rows.length > 1 && worst.n.wait > slow[slow.length - 1].n.wait * 1.3 ? `Patients wait ${minutes(worst.n.wait)} at ${worst.name}, ${minutes(slow[slow.length - 1].n.wait)} at ${slow[slow.length - 1].name}` : "The clinics run alike"} note={month ? `Numbers of ${monthName(month)}` : "The last full month against the month before"} action={<MonthPick value={month || addMonth()} onChange={setMonth} />}>
      <ListTable label="Clinics" rows={rows} href={(r) => `/app/locations/${r.id}`} small={(r) => <>{r.address}</>} columns={[
        { name: "Clinic", cell: (r) => <span className="flex items-center gap-2.5"><span aria-hidden className="size-2.5 shrink-0 rounded-[4px]" style={{ background: clinicColor(clinics, r.id) }} /><span className="min-w-0"><span className="block font-medium">{r.name}</span><span className="block truncate text-xs text-soft max-md:hidden">{r.address}</span></span></span> },
        ...(d.money ? [{ name: "Collected", from: "md" as const, right: true, cell: (r: (typeof rows)[number]) => <span className="figure">{usdShort(r.m.paid)}</span> }, { name: "Refused", from: "lg" as const, right: true, cell: (r: (typeof rows)[number]) => <span className={cn("figure", r.m.denied / (r.m.allowed || 1) > 0.08 && "font-semibold text-bad-ink")}>{usdShort(r.m.denied)}</span> }] : []),
        { name: "Seen", from: "md", right: true, cell: (r) => <span className="figure">{count(r.n.seen)} <Change value={r.b ? change(r.n.seen, r.b.seen) : null} /></span> },
        { name: "On time", from: "lg", right: true, cell: (r) => <span className="figure">{share(r.n.onTime)}</span> },
        { name: "Did not come", from: "md", right: true, cell: (r) => <span className="figure">{share(r.n.noShows / (r.n.booked || 1), 1)}</span> },
        { name: "Wait", right: true, cell: (r) => <span className={cn("figure whitespace-nowrap", r === worst && "font-semibold text-bad-ink")}>{minutes(r.n.wait)}</span> },
      ]} />
      {pair.length === 2 && (
        <Panel className="mt-4" title="Two clinics side by side" note="Further out is better on every spoke." action={<div className="flex flex-wrap justify-end gap-2"><Filter label="First clinic" value={left} onChange={setLeft} options={rows.map((r) => ({ value: r.id, label: r.name }))} /><Filter label="Second clinic" value={right} onChange={setRight} options={rows.map((r) => ({ value: r.id, label: r.name }))} /></div>}>
          <ClinicRadar spokes={spokes.map((s) => s[0])} series={pair.map((r) => ({ name: r.name, color: clinicColor(clinics, r.id), values: spokes.map((s) => s[1](r)), texts: spokes.map((s) => s[2](r)) }))} />
        </Panel>
      )}
    </Section>
  );
}
const addMonth = () => { const d = new Date(`${today().slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

export function ClinicPage({ id }: { id: string }) {
  const q = api.useClinicQuery(id);
  return <><BackLink href="/app/locations">Clinics</BackLink><Load q={q}>{(f) => <ClinicLive f={f} />}</Load></>;
}
function ClinicLive({ f }: { f: ClinicFile }) {
  const c = f.clinic;
  const now = useNow();
  const can = useCan();
  const [picked, setPicked] = useState("");
  const [open, setOpen] = useState<"edit" | "close" | null>(null);
  const [visit, setVisit] = useState("");
  const [openDay, { isLoading }] = api.useOpenDayMutation();
  const waiting = f.queue.filter((a) => a.status === "ARRIVED");
  const left = f.staff.reduce((n, s) => n + Math.max(0, s.booked - s.done), 0);
  const busy = f.rooms.filter((r) => r.state === "BUSY").length;
  const edit = can("locations", "edit");
  const n: ClinicNumbers = f.now;
  return (
    <>
      <PageHead title={`${busy} of ${f.rooms.length} rooms in use${waiting.length ? `, ${waiting.length} waiting` : ""}`} note={<>{c.name}, {c.address}, {c.phone}. Open {minuteText(c.opens)} to {minuteText(c.closes)}.</>}>
        {can("schedule") && <Button size="lg" variant="outline" nativeButton={false} render={<Link href={`/app/appointments?clinic=${c.id}`} />}>Calendar</Button>}
        {edit && <Button size="lg" variant="outline" onClick={() => setOpen("edit")}><Pencil />Details</Button>}
      </PageHead>
      <div className="grid items-start gap-4 xl:grid-cols-[1.9fr_1fr]">
        <div className="grid gap-2">
          <ClinicView rooms={f.rooms} queue={waiting.length} picked={picked} onPick={setPicked} className="h-[20rem] sm:h-[30rem]" />
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-soft">{Object.values(ROOMS).map((r) => <li key={r.name} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full" style={{ background: r.color }} />{r.name}</li>)}<li>Drag to look from the side</li></ul>
        </div>
        <Panel title="Rooms now">
          <ul className="-mx-2">
            {f.rooms.map((r) => <li key={r.id}><button type="button" aria-pressed={picked === r.id} onClick={() => setPicked(picked === r.id ? "" : r.id)} className={cn("ring-focus flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm", picked === r.id ? "bg-mint" : "hover:bg-muted")}><span className="w-24 shrink-0 font-medium">{r.name}</span><span className="min-w-0 flex-1 text-soft">{r.state === "BUSY" ? <><span className="block truncate text-ink">{r.patientName}</span><span className="block truncate text-xs">{r.staffName}{r.since && now > 0 && `, ${length(now - Date.parse(r.since))}`}</span></> : ""}</span><StateTag of={ROOMS} value={r.state} /></button></li>)}
          </ul>
        </Panel>
      </div>
      <Figures className="mt-4">
        <Figure label="Seen in 30 days" value={count(n.seen)}><Change value={change(n.seen, f.before.seen)} /> from the 30 days before</Figure>
        <Figure label="Wait" value={minutes(n.wait)}>{minutes(f.before.wait)} before</Figure>
        <Figure label="On time" value={share(n.onTime)}>{share(f.before.onTime)} before</Figure>
        <Figure label="Did not come" value={share(n.noShows / (n.booked || 1), 1)}>{share(f.before.noShows / (f.before.booked || 1), 1)} before</Figure>
      </Figures>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={waiting.length ? `${plural(waiting.length, "patient waits", "patients wait")}` : "Nobody waits"} note={left > waiting.length ? `${plural(left, "visit")} of today not finished yet` : undefined}>
          {f.queue.length ? <ul className="-mx-2">{f.queue.slice(0, 9).map((a) => <li key={a.id}><button type="button" onClick={() => setVisit(a.id)} className="ring-focus flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-muted"><span className="figure w-16 shrink-0 text-soft">{clock(a.startsAt)}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.patientName}</span><span className="block truncate text-xs text-soft">{a.staffName}{a.status === "ARRIVED" && a.arrivedAt && now > 0 && `, waits ${length(now - Date.parse(a.arrivedAt))}`}</span></span><StateTag of={VISITS} value={a.status} /></button></li>)}</ul> : <p className="text-sm text-soft">The queue fills when patients check in.</p>}
        </Panel>
        <Panel title="Who works today">{f.staff.length ? <ul className="divide-y">{f.staff.map((s) => <li key={s.id} className="flex items-center gap-3 py-2 text-sm first:pt-0 last:pb-0"><Person name={s.name} sub={s.title} className={cn("flex-1", s.off && "opacity-50")} /><span className="figure text-right text-xs text-soft">{s.off ? "Off" : `${minuteText(s.from)} to ${minuteText(s.to)}`}{s.booked > 0 && <span className="block">{s.done} of {s.booked} visits done</span>}{s.late > 0 && <span className="block font-medium text-warn-ink">{s.late} min late</span>}</span></li>)}</ul> : <Empty title="Nobody is planned today" />}</Panel>
        {f.hours.length > 0 && <Panel title="Rooms in use by hour" note="Average of the last 30 days"><Columns name="Rooms" rows={f.hours.map((h) => ({ label: minuteText(Number(h.key) * 60).replace(":00", ""), value: h.value }))} format={(x) => x.toFixed(1)} /></Panel>}
        <Panel title="Closed days" action={edit && <Button variant="ghost" size="sm" onClick={() => setOpen("close")}><CalendarOff />Close a day</Button>}>{f.closed.length ? <ul className="divide-y text-sm">{f.closed.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"><span><span className="font-medium">{dayFull(x.day)}</span><span className="block text-xs text-soft">{x.reason}</span></span>{edit && <Button variant="ghost" size="icon" aria-label={`Open on ${dayFull(x.day)} again`} disabled={isLoading} onClick={() => act(openDay(x.id), "Open again")}><Trash2 /></Button>}</li>)}</ul> : <p className="text-sm text-soft">No closed days are planned.</p>}</Panel>
      </div>
      <VisitSheet visit={f.queue.find((a) => a.id === visit) ?? null} onClose={() => setVisit("")} />
      {open === "edit" && <ClinicForm c={c} onClose={() => setOpen(null)} />}
      {open === "close" && <CloseForm c={c} onClose={() => setOpen(null)} />}
    </>
  );
}
function ClinicForm({ c, onClose }: { c: Clinic; onClose: () => void }) {
  const [save, { isLoading, error }] = api.useSaveClinicMutation();
  const { values, text } = useForm({ name: c.name, address: c.address, phone: c.phone, opens: minuteInput(c.opens), closes: minuteInput(c.closes) });
  return (
    <FormDialog open onClose={onClose} title={`Change ${c.name}`} submit="Save" busy={isLoading} error={otherError(error, ["name", "address", "phone", "opens", "closes"])} onSubmit={async () => { if ("data" in (await save({ id: c.id, slug: c.slug, ...values, opens: minuteOfInput(values.opens), closes: minuteOfInput(values.closes) }))) onClose(); }}>
      <TextField label="Name" error={errorOf(error, "name")} {...text("name")} /><TextField label="Address" error={errorOf(error, "address")} {...text("address")} /><TextField label="Phone" type="tel" error={errorOf(error, "phone")} {...text("phone")} />
      <div className="grid grid-cols-2 gap-3"><TextField label="Opens" type="time" error={errorOf(error, "opens")} {...text("opens")} /><TextField label="Closes" type="time" error={errorOf(error, "closes")} {...text("closes")} /></div>
    </FormDialog>
  );
}
function CloseForm({ c, onClose }: { c: Clinic; onClose: () => void }) {
  const [close, { isLoading, error }] = api.useCloseDayMutation();
  const { values, text } = useForm({ day: addDays(today(), 14), reason: "" });
  return <FormDialog open onClose={onClose} title={`Close ${c.name} for a day`} note="Nobody can book on this day any more." submit="Close the day" busy={isLoading} error={otherError(error, ["day", "reason"])} onSubmit={async () => { if ("data" in (await close({ id: c.id, ...values }))) onClose(); }}><TextField label="Day" type="date" min={addDays(today(), 1)} error={errorOf(error, "day")} {...text("day")} /><TextField label="Reason" placeholder="New floor in the hall" error={errorOf(error, "reason")} {...text("reason")} /></FormDialog>;
}
