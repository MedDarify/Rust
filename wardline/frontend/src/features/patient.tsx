"use client";

import { CalendarPlus, Droplet, Eye, FlaskConical, HeartPulse, NotebookPen, Pencil, Pill, Stethoscope, Thermometer, TriangleAlert, Weight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AnimatedTooltip } from "@/components/aceternity/animated-tooltip";
import { Timeline } from "@/components/aceternity/timeline";
import { PressureLines } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { Choices, Empty, Load, Panel, PersonMark, Row, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { plural, usd } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { CLAIMS, LABS, SEXES, STEPS, VISITS } from "@/lib/names";
import { ago, birthday, clock, date, day, dayOf, length, shortDate } from "@/lib/time";
import type { Contact, Medication, PatientPage, PatientVisit } from "@/lib/types";
import { api } from "@/store/api";
import { BookingDialog } from "./booking";
import { LabDialog } from "./lab-forms";
import { MedicationDialog, NoteDialog, PatientDialog, RevealDialog, VitalsDialog } from "./patient-forms";

export function PatientView({ id }: { id: string }) {
  const q = api.usePatientQuery(id);
  return <><BackLink href="/app/patients">Patients</BackLink><Load q={q}>{(d) => <Profile d={d} />}</Load></>;
}

type Open = "book" | "vitals" | "note" | "medication" | "lab" | "edit" | "reveal" | null;
const TABS = ["timeline", "visits", "vitals", "medication", "labs", "billing"] as const;
type Tab = (typeof TABS)[number];

function Profile({ d }: { d: PatientPage }) {
  const { patient: p, clinical } = d;
  const can = useCan();
  const [open, setOpen] = useState<Open>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [asked, setTab] = useParam<Tab>("tab", "timeline", TABS);
  const tabs = [
    { value: "timeline" as const, label: "Timeline" },
    { value: "visits" as const, label: "Visits", count: d.visits.length },
    ...(clinical ? [{ value: "vitals" as const, label: "Vitals" }, { value: "medication" as const, label: "Medication", count: clinical.medications.filter((m) => !m.stoppedAt).length }, { value: "labs" as const, label: "Labs", count: clinical.labs.length }] : []),
    ...(d.claims ? [{ value: "billing" as const, label: "Billing", count: d.claims.length }] : []),
  ];
  const tab = tabs.some((t) => t.value === asked) ? asked : "timeline";
  const inside = d.visits.find((v) => ["CHECKED_IN", "IN_VISIT", "DIAGNOSTICS", "CHECKOUT"].includes(v.status));
  const next = d.visits.filter((v) => v.status === "BOOKED" || v.status === "CONFIRMED").at(-1);
  const close = () => setOpen(null);
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <PersonMark name={p.name} className="size-14 text-lg" />
          <div className="min-w-0">
            <h1 className="wide text-2xl leading-8 font-semibold">{p.name}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-soft"><span className="figure">{p.mrn}</span><span>{SEXES[p.sex]}, {p.age} years</span>{d.admission && <Tag tone="info">Bed {d.admission.bed}</Tag>}{inside && <Tag tone={VISITS[inside.status].tone}>{VISITS[inside.status].name}</Tag>}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("patients", "edit") && <Button variant="outline" size="lg" onClick={() => setOpen("edit")}><Pencil />Change</Button>}
          {clinical && can("clinical", "edit") && <><Button variant="outline" size="lg" onClick={() => setOpen("vitals")}><HeartPulse />Vitals</Button><Button variant="outline" size="lg" onClick={() => setOpen("note")}><NotebookPen />Note</Button></>}
          {can("schedule", "edit") && <Button size="lg" onClick={() => setOpen("book")}><CalendarPlus />Book a visit</Button>}
        </div>
      </header>
      {p.allergies && p.allergies.length > 0 && <p className="mb-4 flex items-center gap-2.5 rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad-ink"><TriangleAlert className="size-4 shrink-0" aria-hidden />Allergic to {p.allergies.join(", ")}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-5">
        <aside className="grid gap-4 lg:gap-5">
          {d.admission && (
            <Panel title="In a bed" action={<Tag tone={STEPS[d.admission.step].tone}>{STEPS[d.admission.step].name}</Tag>}>
              <dl><Row label="Bed">{d.admission.bed}</Row><Row label="Ward">{d.admission.unit}</Row><Row label="Reason">{d.admission.reason}</Row><Row label="Since">{day(d.admission.admittedAt)}</Row><Row label="Leaves about">{day(d.admission.expectedOutAt)}</Row></dl>
            </Panel>
          )}
          <Panel title="Next visit">
            {next ? <div className="text-sm"><p className="font-medium">{day(next.startsAt)}, {clock(next.startsAt)}</p><p className="mt-0.5 text-soft">{next.kind} with {next.doctor}</p><p className="text-soft">{next.location}, {next.room}</p></div> : <p className="text-sm text-soft">Nothing is booked.</p>}
          </Panel>
          <Panel title="Details">
            <dl>
              <Row label="Born">{contact ? birthday(contact.birthDate) : p.contact.birthDate}</Row>
              <Row label="Phone">{contact?.phone ?? p.contact.phone}</Row>
              <Row label="Email">{contact?.email ?? p.contact.email}</Row>
              <Row label="Address">{contact?.address ?? p.contact.address}</Row>
              <Row label="Language">{p.language}</Row>
              <Row label="Payer">{p.payer}</Row>
              <Row label="Member number">{contact?.memberId ?? p.contact.memberId}</Row>
            </dl>
            {can("contacts") && (contact ? <Button variant="ghost" className="mt-3 w-full" onClick={() => setContact(null)}>Hide contact details</Button> : <Button variant="secondary" className="mt-3 w-full" onClick={() => setOpen("reveal")}><Eye />Show contact details</Button>)}
          </Panel>
          {d.team.length > 0 && <Panel title="Care team" note={p.doctor ? `Main doctor: ${p.doctor.name}` : undefined}><AnimatedTooltip people={d.team.map((t) => ({ id: t.id, name: t.name, title: `${t.title}, ${plural(t.visits, "visit")}` }))} /></Panel>}
          {d.messages.length > 0 && <Panel title="Messages" note="Written here, not sent yet"><ul className="grid gap-3 text-sm">{d.messages.map((m) => <li key={m.id}><p>{m.body}</p><p className="mt-0.5 text-xs text-soft">{ago(m.createdAt)}</p></li>)}</ul></Panel>}
        </aside>
        <div className="min-w-0">
          <Choices label="Part of the file" value={tab} onChange={setTab} options={tabs} className="mb-4" />
          {tab === "timeline" && <Panel><History d={d} /></Panel>}
          {tab === "visits" && <Visits visits={d.visits} />}
          {tab === "vitals" && clinical && <Vitals d={clinical} onAdd={can("clinical", "edit") ? () => setOpen("vitals") : undefined} />}
          {tab === "medication" && clinical && <Medications list={clinical.medications} onAdd={can("clinical", "edit") ? () => setOpen("medication") : undefined} />}
          {tab === "labs" && clinical && (
            <Panel title="Lab orders" action={can("clinical", "edit") && <Button variant="outline" onClick={() => setOpen("lab")}><FlaskConical />Order a test</Button>}>
              {clinical.labs.length ? (
                <ul>{clinical.labs.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b py-3 text-sm first:pt-0 last:border-0 last:pb-0">
                    <span><span className="block font-medium">{l.test}</span><span className="text-xs text-soft">{day(l.orderedAt)}</span></span>
                    <span className="flex items-center gap-3">{l.value !== null && <span className="text-right"><span className="figure block font-medium">{l.value} {l.unit}</span><span className="text-xs text-soft">usual {l.low} to {l.high}</span></span>}{l.flag && l.flag !== "normal" ? <Tag tone="bad">Too {l.flag}</Tag> : <Tag tone={LABS[l.status].tone}>{LABS[l.status].name}</Tag>}</span>
                  </li>
                ))}</ul>
              ) : <Empty title="No lab orders yet" />}
            </Panel>
          )}
          {tab === "billing" && d.claims && (
            <Panel title="Claims">
              {d.claims.length ? <ul>{d.claims.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b py-3 text-sm first:pt-0 last:border-0 last:pb-0">
                  <span><Link href={`/app/billing/${c.id}`} className="ring-focus rounded-sm font-medium underline decoration-quiet underline-offset-4 hover:decoration-ink">{c.number}</Link><span className="block text-xs text-soft">{c.service}, {day(c.serviceAt)}</span></span>
                  <span className="flex items-center gap-3"><span className="figure font-medium">{usd(c.amountCents)}</span><Tag tone={CLAIMS[c.status].tone}>{CLAIMS[c.status].name}</Tag></span>
                </li>
              ))}</ul> : <Empty title="No claims yet">A finished visit makes one.</Empty>}
            </Panel>
          )}
        </div>
      </div>
      {open === "book" && <BookingDialog start={{ patient: p, doctorId: p.doctor?.id }} onClose={close} />}
      {open === "vitals" && <VitalsDialog id={p.id} onClose={close} />}
      {open === "note" && <NoteDialog id={p.id} onClose={close} />}
      {open === "medication" && <MedicationDialog id={p.id} allergies={p.allergies ?? []} onClose={close} />}
      {open === "lab" && <LabDialog patient={p} doctorId={p.doctor?.id} onClose={close} />}
      {open === "edit" && <PatientDialog patient={p} contact={contact ?? undefined} onClose={() => { setContact(null); close(); }} />}
      {open === "reveal" && <RevealDialog id={p.id} name={p.name} onClose={close} onShow={setContact} />}
    </>
  );
}

type Event = { key: string; at: string; icon: LucideIcon; title: string; text?: string; tag?: React.ReactNode };

/** Everything that happened, newest first, grouped by day. */
function History({ d }: { d: PatientPage }) {
  const [all, setAll] = useState(false);
  const events: Event[] = [
    ...d.visits.map((v) => ({ key: v.id, at: v.startsAt, icon: Stethoscope, title: `${v.kind} with ${v.doctor}`, text: [`${v.department}, ${v.location}`, v.reason].filter(Boolean).join(". "), tag: <Tag tone={VISITS[v.status].tone}>{VISITS[v.status].name}</Tag> })),
    ...(d.clinical?.notes ?? []).map((n) => ({ key: n.id, at: n.createdAt, icon: NotebookPen, title: `Note by ${n.author}`, text: n.body })),
    ...(d.clinical?.labs ?? []).map((l) => ({ key: l.id, at: l.orderedAt, icon: FlaskConical, title: l.value === null ? `${l.test} ordered` : `${l.test}: ${l.value} ${l.unit}`, tag: l.flag && l.flag !== "normal" ? <Tag tone="bad">Too {l.flag}</Tag> : <Tag tone={LABS[l.status].tone}>{LABS[l.status].name}</Tag> })),
    ...(d.clinical?.medications ?? []).map((m) => ({ key: m.id, at: m.startedAt, icon: Pill, title: `Started ${m.name}`, text: `${m.dose}, ${m.schedule.toLowerCase()}` })),
    ...(d.admission ? [{ key: d.admission.id, at: d.admission.admittedAt, icon: HeartPulse, title: `Admitted to ${d.admission.unit}`, text: d.admission.reason }] : []),
  ].sort((a, b) => b.at.localeCompare(a.at));
  if (!events.length) return <Empty title="Nothing has happened yet">Book the first visit and the timeline starts here.</Empty>;
  const days: { day: string; events: Event[] }[] = [];
  for (const e of events) {
    const key = dayOf(e.at);
    const last = days.at(-1);
    if (last?.day === key) last.events.push(e);
    else days.push({ day: key, events: [e] });
  }
  const shown = all ? days : days.slice(0, 8);
  return (
    <>
      <Timeline data={shown.map((g) => ({
        key: g.day,
        title: date(g.events[0].at),
        content: (
          <ul className="grid gap-4">
            {g.events.map((e) => (
              <li key={e.key} className="flex gap-3 text-sm">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-well"><e.icon className="size-4" /></span>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><p className="font-medium">{e.title}</p>{e.tag}</div>{e.text && <p className="mt-0.5 leading-relaxed text-soft">{e.text}</p>}</div>
              </li>
            ))}
          </ul>
        ),
      }))} />
      {days.length > shown.length && <Button variant="secondary" className="mt-6 w-full" onClick={() => setAll(true)}>Show {plural(days.length - shown.length, "older day")}</Button>}
    </>
  );
}

function Visits({ visits }: { visits: PatientVisit[] }) {
  if (!visits.length) return <Panel><Empty title="No visits yet" /></Panel>;
  const wait = (v: PatientVisit) => (v.checkedInAt && v.visitAt ? length(Date.parse(v.visitAt) - Date.parse(v.checkedInAt)) : null);
  return (
    <Panel title="All visits">
      <ul>{visits.map((v) => (
        <li key={v.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b py-3 text-sm first:pt-0 last:border-0 last:pb-0">
          <span className="min-w-0"><span className="block font-medium">{v.kind}</span><span className="block text-xs text-soft">{day(v.startsAt)}, {clock(v.startsAt)}, {v.doctor}, {v.department}</span></span>
          <span className="flex items-center gap-3">{wait(v) && <span className="text-xs text-soft">waited {wait(v)}</span>}<Tag tone={VISITS[v.status].tone}>{VISITS[v.status].name}</Tag></span>
        </li>
      ))}</ul>
    </Panel>
  );
}

function Vitals({ d, onAdd }: { d: NonNullable<PatientPage["clinical"]>; onAdd?: () => void }) {
  const last = d.vitals.at(-1);
  if (!last) return <Panel><Empty title="No vitals yet" action={onAdd && <Button onClick={onAdd}>Record vitals</Button>} /></Panel>;
  const tiles: { icon: LucideIcon; name: string; value: string; unit: string; odd: boolean }[] = [
    { icon: HeartPulse, name: "Blood pressure", value: `${last.systolic}/${last.diastolic}`, unit: "mmHg", odd: last.systolic > 130 || last.systolic < 90 || last.diastolic > 85 },
    { icon: Stethoscope, name: "Pulse", value: String(last.pulse), unit: "/min", odd: last.pulse > 100 || last.pulse < 50 },
    { icon: Droplet, name: "Oxygen", value: String(last.oxygen), unit: "%", odd: last.oxygen < 94 },
    { icon: Thermometer, name: "Temperature", value: (last.tempTenth / 10).toFixed(1), unit: "°C", odd: last.tempTenth >= 380 || last.tempTenth < 355 },
    { icon: Weight, name: "Weight", value: (last.weightTenth / 10).toFixed(1), unit: "kg", odd: false },
  ];
  return (
    <div className="grid gap-4">
      <Panel title="Latest vitals" note={`${day(last.takenAt)}, by ${last.takenBy}`} action={onAdd && <Button variant="outline" onClick={onAdd}>Record vitals</Button>}>
        <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
          {tiles.map((t) => <div key={t.name} className="rounded-xl bg-muted p-3.5"><dt className="flex items-center gap-1.5 text-xs text-soft"><t.icon className="size-3.5" aria-hidden />{t.name}</dt><dd className="mt-1.5"><span className="numeral text-xl">{t.value}</span> <span className="text-xs text-soft">{t.unit}</span>{t.odd && <span className="mt-1 block text-xs font-medium text-warn-ink">Outside the usual range</span>}</dd></div>)}
        </dl>
      </Panel>
      {d.vitals.length > 1 && <Panel title="Blood pressure" note={`The last ${d.vitals.length} measurements. The shaded bands are the usual range.`}><PressureLines vitals={d.vitals} /></Panel>}
    </div>
  );
}

function Medications({ list, onAdd }: { list: Medication[]; onAdd?: () => void }) {
  const [stopping, setStopping] = useState<Medication | null>(null);
  const [stop, { isLoading }] = api.useStopMedicationMutation();
  return (
    <Panel title="Medication" action={onAdd && <Button variant="outline" onClick={onAdd}><Pill />Add a medication</Button>}>
      {list.length ? <ul>{list.map((m) => (
        <li key={m.id} className="flex items-center justify-between gap-4 border-b py-3 text-sm first:pt-0 last:border-0 last:pb-0">
          <span className={m.stoppedAt ? "text-soft" : undefined}><span className="block font-medium">{m.name} <span className="figure font-normal">{m.dose}</span></span><span className="block text-xs text-soft">{m.schedule}. {m.stoppedAt ? `${shortDate(m.startedAt)} to ${date(m.stoppedAt)}` : `Since ${date(m.startedAt)}, ${m.addedBy}`}</span></span>
          {m.stoppedAt ? <Tag>Stopped</Tag> : onAdd ? <Button variant="ghost" onClick={() => setStopping(m)}>Stop</Button> : <Tag tone="good">Taking</Tag>}
        </li>
      ))}</ul> : <Empty title="No medication">Nothing is written down for this patient.</Empty>}
      <Confirm open={!!stopping} onClose={() => setStopping(null)} title={`Stop ${stopping?.name}?`} action="Stop it" busy={isLoading} onConfirm={async () => { if (stopping && (await act(stop(stopping.id), `Stopped ${stopping.name}`))) setStopping(null); }}>It stays in the list with today as its last day.</Confirm>
    </Panel>
  );
}
