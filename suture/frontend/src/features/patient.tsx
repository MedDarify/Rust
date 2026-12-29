"use client";

import { Pencil, Plus, Send, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { ResultLine } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { Choices, Empty, Load, Panel, PersonMark, Row, StateTag, Tag } from "@/components/shared/bits";
import { BookDialog, whoOf } from "@/components/shared/booking";
import { useClinics } from "@/components/shared/clinic";
import { errorOf, FormDialog, otherError, SwitchField, TextField, useForm } from "@/components/shared/form";
import { VisitSheet } from "@/components/shared/visit-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { act } from "@/lib/act";
import { plural, usd } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { CLAIMS, INVOICES, kindName, NOTES, PATIENTS, payerName, VISITS } from "@/lib/names";
import { addDays, age, ago, clock, date, dayFull, dayShort, day as dayName, readDays, today } from "@/lib/time";
import type { Medicine, PatientFile, TestResult } from "@/lib/types";
import { api } from "@/store/api";
import { PatientForm } from "./patients";

type Part = "file" | "visits" | "results" | "messages" | "money";

export function PatientPage({ id }: { id: string }) {
  const q = api.usePatientQuery(id);
  return <><BackLink href="/app/patients">Patients</BackLink><Load q={q}>{(f) => <File f={f} />}</Load></>;
}

function File({ f }: { f: PatientFile }) {
  const p = f.patient;
  const can = useCan();
  const { nameOf } = useClinics();
  const [part, setPart] = useParam<Part>("part", "file", ["file", "visits", "results", "messages", "money"]);
  const [open, setOpen] = useState<"edit" | "book" | null>(null);
  const clinical = can("clinical");
  const parts = [
    { value: "file" as const, label: "File" },
    { value: "visits" as const, label: "Visits" },
    ...(clinical ? [{ value: "results" as const, label: "Results" }] : []),
    { value: "messages" as const, label: "Messages", count: p.unread || undefined },
    ...(can("billing") ? [{ value: "money" as const, label: "Money" }] : []),
  ].filter((x) => can("schedule") || x.value !== "visits");
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-4">
        <PersonMark name={p.name} className="size-16 text-lg" />
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="say text-3xl sm:text-4xl">{p.name}</h1>
          <p className="mt-1 text-sm text-soft">{age(p.born)} years, {p.sex.toLowerCase()}. Record {p.recordNo}, {nameOf(p.clinicId)}.</p>
        </div>
        <StateTag of={PATIENTS} value={p.state} />
        <div className="flex gap-2">
          {can("patients", "edit") && <Button size="lg" variant="outline" onClick={() => setOpen("edit")}><Pencil />Details</Button>}
          {can("schedule", "edit") && <Button size="lg" onClick={() => setOpen("book")}>Book a visit</Button>}
        </div>
      </header>
      {f.allergies.length > 0 && <p className="mb-4 flex items-start gap-2 rounded-lg bg-bad-soft px-3 py-2.5 text-sm text-bad-ink"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><span><span className="font-semibold">Allergic to {f.allergies.map((a) => a.name).join(", ")}.</span> {f.allergies.map((a) => a.reaction).filter(Boolean).join(", ")}</span></p>}
      <Choices label="Part of the file" className="mb-4" value={part} onChange={setPart} options={parts} />
      {{ file: <Overview f={f} />, visits: <Visits f={f} />, results: <Results rows={f.results} />, messages: <Messages f={f} />, money: <Money id={p.id} /> }[part]}
      {open === "edit" && <PatientForm patient={p} onClose={() => setOpen(null)} />}
      {open === "book" && <BookDialog start={{ who: whoOf(p) }} onClose={() => setOpen(null)} />}
    </>
  );
}

function Overview({ f }: { f: PatientFile }) {
  const p = f.patient;
  const can = useCan();
  const [adding, setAdding] = useState<"allergy" | "medicine" | null>(null);
  const clinical = can("clinical");
  const edit = can("clinical", "edit");
  const left = clinical || f.brief.length > 0;
  return (
    <div className={cn("grid items-start gap-4", left ? "lg:grid-cols-[1.5fr_1fr]" : "max-w-3xl")}>
      <div className={cn("grid gap-4", !left && "hidden")}>
        {f.brief.length > 0 && (
          <Panel title="Before the next visit" note="Read from the file. Each line says where it comes from.">
            <ul className="grid gap-3">
              {f.brief.map((b) => <li key={b.text} className="flex gap-3"><span aria-hidden className={cn("stitch-down mt-1 w-0.5 shrink-0 self-stretch", b.tone === "bad" ? "text-bad" : b.tone === "warn" ? "text-warn" : "text-green")} /><span><span className="block">{readDays(b.text)}</span><span className="text-xs text-soft">{readDays(b.source)}</span></span></li>)}
            </ul>
          </Panel>
        )}
        {clinical && (
          <Panel title="Medicines" action={edit && <Button variant="ghost" size="sm" onClick={() => setAdding("medicine")}><Plus />Add</Button>}>
            {f.medicines.length ? <ul className="divide-y">{f.medicines.map((m) => <MedicineRow key={m.id} m={m} edit={edit} />)}</ul> : <p className="text-sm text-soft">Takes no medicine that we know of.</p>}
          </Panel>
        )}
        {clinical && f.problems.length > 0 && <Panel title="Conditions"><ul className="divide-y text-sm">{f.problems.map((x) => <li key={x.id} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0"><span className={cn("font-medium", x.state !== "ACTIVE" && "text-soft")}>{x.name}</span><span className="text-soft">{x.state === "ACTIVE" ? "since" : "over, from"} {x.since}</span></li>)}</ul></Panel>}
      </div>
      <div className="grid gap-4">
        <Panel title="Details">
          <dl>
            <Row label="Born">{dayFull(p.born)}</Row>
            <Row label="Phone"><a href={`tel:${p.phone.replaceAll(" ", "")}`} className="underline-offset-4 hover:underline">{p.phone}</a></Row>
            {p.email && <Row label="Email">{p.email}</Row>}
            <Row label="Who pays">{payerName(p.payer)}</Row>
            {p.memberNo && <Row label="Member number">{p.memberNo}</Row>}
            <Row label="Patient since">{dayFull(p.since)}</Row>
            <Row label="Last visit">{p.lastVisit ? dayFull(p.lastVisit) : "Never"}</Row>
            {p.followUp && <Row label="Should come by">{dayFull(p.followUp)}</Row>}
          </dl>
        </Panel>
        <Panel title="Allergies" action={edit && <Button variant="ghost" size="sm" onClick={() => setAdding("allergy")}><Plus />Add</Button>}>
          {f.allergies.length ? <ul className="divide-y text-sm">{f.allergies.map((a) => <li key={a.id} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0"><span className="font-medium">{a.name}</span><span className="text-right text-soft">{a.reaction}{a.year && `, ${a.year}`}</span></li>)}</ul> : <p className="text-sm text-soft">None that we know of.</p>}
        </Panel>
      </div>
      {adding === "allergy" && <AllergyForm id={p.id} onClose={() => setAdding(null)} />}
      {adding === "medicine" && <MedicineForm id={p.id} onClose={() => setAdding(null)} />}
    </div>
  );
}

function MedicineRow({ m, edit }: { m: Medicine; edit: boolean }) {
  const [renew, { isLoading }] = api.useRenewMedicineMutation();
  const [stop, stopping] = api.useStopMedicineMutation();
  const over = m.state !== "ACTIVE";
  const soon = !over && !!m.runsOut && m.runsOut <= addDays(today(), 7);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm first:pt-0 last:pb-0">
      <span className={cn("min-w-0 flex-1 basis-48", over && "text-soft")}><span className={cn("block font-medium", over && "line-through")}>{m.name} {m.dose}</span><span className="text-xs text-soft">{m.how}</span></span>
      {over ? <Tag>Stopped</Tag> : <>
        <span className={cn("text-xs", soon ? "font-medium text-warn-ink" : "text-soft")}>{m.runsOut < today() ? "Ran out" : "Lasts until"} {dayShort(m.runsOut)}<span className="block text-soft">{plural(m.refills, "refill")} left</span></span>
        {edit && <span className="flex gap-1"><Button variant={soon ? "outline" : "ghost"} size="sm" disabled={isLoading} onClick={() => act(renew({ id: m.id, days: 90 }), `${m.name} renewed for 90 days`)}>Renew</Button><Button variant="ghost" size="sm" disabled={stopping.isLoading} onClick={() => act(stop(m.id), `${m.name} stopped`)}>Stop</Button></span>}
      </>}
    </li>
  );
}

function AllergyForm({ id, onClose }: { id: string; onClose: () => void }) {
  const [add, { isLoading, error }] = api.useAddAllergyMutation();
  const { values, text } = useForm({ name: "", reaction: "", year: "" });
  return (
    <FormDialog open onClose={onClose} title="Add an allergy" submit="Add" busy={isLoading} error={otherError(error, ["name", "reaction", "year"])} onSubmit={async () => { if ("data" in (await add({ id, ...values }))) onClose(); }}>
      <TextField label="Allergic to" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <TextField label="What happens" error={errorOf(error, "reaction")} {...text("reaction")} />
      <TextField label="Year" inputMode="numeric" maxLength={4} error={errorOf(error, "year")} {...text("year")} />
    </FormDialog>
  );
}
function MedicineForm({ id, onClose }: { id: string; onClose: () => void }) {
  const [add, { isLoading, error }] = api.useAddMedicineMutation();
  const { values, text, set } = useForm({ name: "", dose: "", how: "", runsOut: addDays(today(), 90), refills: "2", sure: false });
  const allergic = errorOf(error, "sure");
  return (
    <FormDialog open onClose={onClose} title="Add a medicine" submit="Add" busy={isLoading} error={allergic ?? otherError(error, ["name", "dose", "how", "runsOut", "refills"])} onSubmit={async () => { if ("data" in (await add({ id, ...values, refills: Number(values.refills) || 0 }))) onClose(); }}>
      <div className="grid grid-cols-[1fr_8rem] gap-3"><TextField label="Medicine" autoFocus error={errorOf(error, "name")} {...text("name")} /><TextField label="Dose" placeholder="10 mg" error={errorOf(error, "dose")} {...text("dose")} /></div>
      <TextField label="How to take it" placeholder="Once a day in the morning" error={errorOf(error, "how")} {...text("how")} />
      <div className="grid grid-cols-2 gap-3"><TextField label="Lasts until" type="date" error={errorOf(error, "runsOut")} {...text("runsOut")} /><TextField label="Refills" type="number" min={0} max={12} error={errorOf(error, "refills")} {...text("refills")} /></div>
      {(allergic || values.sure) && <SwitchField label="Add it although the patient is allergic" hint="The activity log keeps who decided this." checked={values.sure} onChange={(v) => set("sure", v)} />}
    </FormDialog>
  );
}

function Visits({ f }: { f: PatientFile }) {
  const q = api.usePatientVisitsQuery(f.patient.id);
  const [open, setOpen] = useState("");
  const can = useCan();
  return (
    <Load q={q} rows={2}>
      {({ appointments }) => {
        const coming = appointments.filter((a) => a.status === "BOOKED").reverse();
        const past = appointments.filter((a) => a.status !== "BOOKED");
        const list = (rows: typeof appointments) => <ul className="-mx-2">{rows.map((a) => <li key={a.id}><button type="button" onClick={() => setOpen(a.id)} className="ring-focus flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-2 py-2.5 text-left text-sm hover:bg-muted"><span className="w-40 shrink-0">{dayName(a.startsAt)}, <span className="figure text-soft">{clock(a.startsAt)}</span></span><span className="min-w-0 flex-1 basis-40"><span className="block truncate font-medium">{a.reason}</span><span className="block truncate text-xs text-soft">{a.staffName}, {a.clinicName}</span></span><StateTag of={VISITS} value={a.status} /></button></li>)}</ul>;
        return (
          <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div className="grid gap-4">
              {coming.length > 0 && <Panel title="Coming up">{list(coming)}</Panel>}
              <Panel title="Before">{past.length ? list(past) : <p className="text-sm text-soft">This patient was not here yet.</p>}</Panel>
            </div>
            {can("clinical") && <Panel title="Visit notes">{f.visits.length ? <ul className="-mx-2">{f.visits.map((v) => <li key={v.id}><Link href={`/app/clinical/${v.id}`} className="ring-focus flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{v.reason || kindName(v.kind)}</span><span className="block truncate text-xs text-soft">{date(v.at)}, {v.staffName}</span></span><StateTag of={NOTES} value={v.status} /></Link></li>)}</ul> : <p className="text-sm text-soft">No notes yet.</p>}</Panel>}
            <VisitSheet visit={appointments.find((a) => a.id === open) ?? null} onClose={() => setOpen("")} />
          </div>
        );
      }}
    </Load>
  );
}

function Results({ rows }: { rows: TestResult[] }) {
  const [see, { isLoading }] = api.useSeeResultMutation();
  const can = useCan();
  const names = [...new Set(rows.filter((r) => r.kind === "LAB").map((r) => r.name))];
  const scans = rows.filter((r) => r.kind !== "LAB");
  if (!rows.length) return <Empty title="No results yet">Lab values and scans show up here.</Empty>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {names.map((name) => {
        const all = rows.filter((r) => r.name === name).sort((a, b) => a.takenOn.localeCompare(b.takenOn));
        const last = all[all.length - 1];
        const out = last.value < last.low || last.value > last.high;
        return (
          <Panel key={name} title={name} note={`${dayFull(last.takenOn)}. Normal is ${last.low} to ${last.high} ${last.unit}.`} action={<span className="text-right"><span className="numeral block text-2xl">{last.value}</span><span className={cn("text-xs", out ? "font-medium text-bad-ink" : "text-soft")}>{out ? (last.value > last.high ? "Too high" : "Too low") : "Normal"}</span></span>}>
            <ResultLine points={all.map((r) => ({ day: r.takenOn, value: r.value }))} low={last.low} high={last.high} unit={last.unit} />
            {!last.seenBy && can("clinical", "edit") && <Button className="mt-3" variant="outline" disabled={isLoading} onClick={() => act(see(last.id), "Marked as seen")}>Mark as seen</Button>}
          </Panel>
        );
      })}
      {scans.map((r) => <Panel key={r.id} title={r.name} note={`Taken on ${dayFull(r.takenOn)}`} action={r.flagged ? <Tag tone="bad">Look at this</Tag> : undefined}><p className="text-sm">{r.reading || "The reading is not written yet."}</p>{r.seenBy ? <p className="mt-3 text-xs text-soft">Seen by {r.seenBy}</p> : can("clinical", "edit") && <Button className="mt-3" variant="outline" disabled={isLoading} onClick={() => act(see(r.id), "Marked as seen")}>Mark as seen</Button>}</Panel>)}
    </div>
  );
}

function Messages({ f }: { f: PatientFile }) {
  const [write, { isLoading }] = api.useWriteMessageMutation();
  const [body, setBody] = useState("");
  const can = useCan();
  const rows = [...f.messages].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <Panel className="max-w-3xl">
      {rows.length ? <ol className="grid gap-3">{rows.map((m) => <li key={m.id} className={cn("max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm", m.fromPatient ? "justify-self-start bg-well" : "justify-self-end bg-mint")}><p className="whitespace-pre-line">{m.body}</p><p className="mt-1 text-xs text-soft">{m.fromPatient ? f.patient.name : m.author}, {ago(m.at)}</p></li>)}</ol> : <p className="text-sm text-soft">No messages yet.</p>}
      {can("patients", "edit") && (
        <form className="mt-5 flex items-end gap-2 border-t pt-4" onSubmit={async (e) => { e.preventDefault(); if (body.trim() && (await act(write({ id: f.patient.id, body })))) setBody(""); }}>
          <Textarea aria-label={`Message to ${f.patient.name}`} placeholder={`Write to ${f.patient.name}`} value={body} onChange={(e) => setBody(e.target.value)} className="min-h-11 flex-1 bg-sheet" />
          <Button type="submit" size="lg" disabled={isLoading || !body.trim()}><Send />Send</Button>
        </form>
      )}
    </Panel>
  );
}

function Money({ id }: { id: string }) {
  const q = api.usePatientMoneyQuery(id);
  return (
    <Load q={q} rows={2}>
      {(m) => (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel title="Claims to the payer">{m.claims.length ? <ul className="-mx-2">{m.claims.map((c) => <li key={c.id}><Link href={`/app/billing/claims/${c.id}`} className="ring-focus flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{c.service}</span><span className="text-xs text-soft">{c.claimNo}, {dayFull(c.serviceDay)}</span></span><span className="figure">{usd(c.cents)}</span><StateTag of={CLAIMS} value={c.status} /></Link></li>)}</ul> : <p className="text-sm text-soft">No claims. This patient pays without insurance, or was not here yet.</p>}</Panel>
          <Panel title="Invoices to the patient" note={m.openCents ? `${usd(m.openCents)} is open` : "Nothing is open"}>{m.invoices.length ? <ul className="-mx-2">{m.invoices.map((i) => <li key={i.id}><Link href={`/app/billing/invoices?q=${i.invoiceNo}`} className="ring-focus flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.about}</span><span className="text-xs text-soft">{i.invoiceNo}, due {dayFull(i.dueOn)}</span></span><span className="figure">{usd(i.cents)}</span><StateTag of={INVOICES} value={i.status} /></Link></li>)}</ul> : <p className="text-sm text-soft">No invoices.</p>}</Panel>
        </div>
      )}
    </Load>
  );
}
