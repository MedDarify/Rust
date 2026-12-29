"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { useCalm } from "@/lib/hooks";
import { KINDS, kindName, picks, SOURCES } from "@/lib/names";
import { addDays, age, clock, dayLong, today } from "@/lib/time";
import type { Appointment, Patient } from "@/lib/types";
import { api } from "@/store/api";
import { Person } from "./bits";
import { useClinics } from "./clinic";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "./form";

export type Who = { id: string; name: string; phone: string; clinicId: string };
export const whoOf = (p: Patient): Who => ({ id: p.id, name: p.name, phone: p.phone, clinicId: p.clinicId });

/** Finds a patient by name, record number or phone. */
export function PatientPick({ value, onChange, error }: { value: Who | null; onChange: (w: Who | null) => void; error?: string }) {
  const [typed, setTyped] = useState("");
  const q = useCalm(typed.trim(), 200);
  const { currentData } = api.usePatientsQuery({ q, state: "", clinic: "", payer: "", page: 0 }, { skip: q.length < 2 || !!value });
  if (value) return <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted p-2.5"><Person name={value.name} sub={value.phone} /><button type="button" className="ring-focus rounded-sm px-1 text-sm text-soft underline underline-offset-4 hover:text-ink" onClick={() => onChange(null)}>Pick another</button></div>;
  return (
    <div className="grid gap-1.5">
      <label htmlFor="who" className="text-sm font-medium">Patient</label>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-soft" />
        <Input id="who" type="search" autoComplete="off" autoFocus placeholder="Name, record or phone" aria-invalid={!!error} value={typed} onChange={(e) => setTyped(e.target.value)} className="h-10 bg-sheet pl-9" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {q.length > 1 && currentData && (
        <ul className="max-h-56 overflow-y-auto rounded-lg border bg-sheet p-1">
          {currentData.rows.slice(0, 6).map((p) => <li key={p.id}><button type="button" onClick={() => onChange(whoOf(p))} className="ring-focus w-full rounded-md p-1.5 text-left text-sm hover:bg-muted"><Person name={p.name} sub={`${p.recordNo}, ${age(p.born)} years`} /></button></li>)}
          {!currentData.rows.length && <li className="p-3 text-sm text-soft">Nobody fits. Add the patient in the directory first.</li>}
        </ul>
      )}
    </div>
  );
}

/** Free times of one day. */
function SlotPick({ clinicId, staffId, day, minutes, without, value, onChange, onDay, error }: { clinicId: string; staffId: string; day: string; minutes: number; without?: string; value: string; onChange: (key: string) => void; onDay: (day: string) => void; error?: string }) {
  const { currentData, isFetching } = api.useSlotsQuery({ day, minutes, clinic: clinicId, staff: staffId, without }, { skip: !clinicId || !day });
  const slots = currentData?.slots ?? [];
  const staff = [...new Map(slots.map((s) => [s.staffId, s.staffName])).entries()];
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-sm font-medium">Free times on {dayLong(day)}</legend>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className={cn("max-h-56 overflow-y-auto rounded-lg border bg-sheet p-3 transition-opacity", isFetching && "opacity-50")}>
        {staff.map(([id, name]) => (
          <div key={id} className="mb-3 last:mb-0">
            <p className="mb-1.5 text-xs text-soft">{name}</p>
            <div className="flex flex-wrap gap-1.5">
              {slots.filter((s) => s.staffId === id).map((s) => {
                const key = `${s.staffId}|${s.startsAt}`;
                return <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={cn("ring-focus figure h-8 rounded-md border px-2.5 text-sm", value === key ? "border-green bg-mint font-medium" : "hover:bg-muted")}>{clock(s.startsAt)}</button>;
              })}
            </div>
          </div>
        ))}
        {currentData && !slots.length && <p className="text-sm text-soft">Nothing is free on this day. {currentData.nextDay && <button type="button" className="ring-focus rounded-sm font-medium text-green underline underline-offset-4" onClick={() => onDay(currentData.nextDay)}>Go to {dayLong(currentData.nextDay)}</button>}</p>}
        {!currentData && <p className="text-sm text-soft">Looking for free times</p>}
      </div>
    </fieldset>
  );
}

type Start = { who?: Who; kind?: string; clinicId?: string; staffId?: string; day?: string; waitingId?: string; reason?: string };
export function BookDialog({ start = {}, onClose }: { start?: Start; onClose: () => void }) {
  const { clinics, options } = useClinics();
  const [who, setWho] = useState<Who | null>(start.who ?? null);
  const first = start.clinicId || start.who?.clinicId || clinics[0]?.id || "";
  const { values, set, text } = useForm({ kind: start.kind ?? "FOLLOW_UP", clinicId: first, staffId: start.staffId ?? "", day: start.day && start.day >= today() ? start.day : addDays(today(), 1), slot: "", source: "PHONE", reason: start.reason ?? "" });
  const { data: staff } = api.useCalendarQuery({ from: values.day, to: values.day, clinic: values.clinicId, staff: "" }, { skip: !values.clinicId });
  const [book, { isLoading, error }] = api.useBookMutation();
  const change = (key: "kind" | "clinicId" | "staffId" | "day", v: string) => { set(key, v); set("slot", ""); if (key === "clinicId") set("staffId", ""); };
  const minutes = KINDS[values.kind].minutes;
  const known = ["patient", "kind", "clinic", "time", "reason"];
  const [missing, setMissing] = useState(false);
  return (
    <FormDialog open wide onClose={onClose} title="Book a visit" submit="Book the visit" busy={isLoading} error={otherError(error, known)} onSubmit={async () => {
      setMissing(!who);
      if (!who) return;
      const [staffId = "", startsAt = ""] = values.slot.split("|");
      if ("data" in (await book({ patientId: who.id, patientName: who.name, patientPhone: who.phone, staffId, clinicId: values.clinicId, startsAt, minutes, kind: values.kind, reason: values.reason || kindName(values.kind), source: values.source, waitingId: start.waitingId ?? "" }))) onClose();
    }}>
      <PatientPick value={who} onChange={(w) => { setWho(w); if (w && !start.clinicId) change("clinicId", w.clinicId); }} error={missing && !who ? "Pick a patient" : errorOf(error, "patient")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <PickField label="Kind of visit" value={values.kind} onChange={(v) => change("kind", v)} hint={`Takes ${minutes} minutes`} error={errorOf(error, "kind")} options={picks(KINDS)} />
        <PickField label="Clinic" value={values.clinicId} onChange={(v) => change("clinicId", v)} error={errorOf(error, "clinic")} options={options} />
        <TextField label="Day" type="date" min={today()} value={values.day} onChange={(e) => e.target.value && change("day", e.target.value)} />
        <PickField label="With" value={values.staffId || "any"} onChange={(v) => change("staffId", v === "any" ? "" : v)} options={[{ value: "any", label: "Anyone who is free" }, ...(staff?.staff ?? []).filter((s) => !s.off).map((s) => ({ value: s.id, label: s.name }))]} />
      </div>
      <SlotPick clinicId={values.clinicId} staffId={values.staffId} day={values.day} minutes={minutes} value={values.slot} onChange={(v) => set("slot", v)} onDay={(d) => change("day", d)} error={errorOf(error, "time")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Reason" hint="What the patient says" error={errorOf(error, "reason")} {...text("reason")} />
        <PickField label="How they asked" value={values.source} onChange={(v) => set("source", v)} options={picks(SOURCES)} />
      </div>
    </FormDialog>
  );
}

export function MoveDialog({ visit, onClose }: { visit: Appointment; onClose: () => void }) {
  const { values, set } = useForm({ day: visit.startsAt.slice(0, 10) > today() ? visit.startsAt.slice(0, 10) : addDays(today(), 1), slot: "" });
  const [move, { isLoading, error }] = api.useMoveMutation();
  return (
    <FormDialog open wide onClose={onClose} title={`Move the visit of ${visit.patientName}`} note={`Now on ${dayLong(visit.startsAt.slice(0, 10))} at ${clock(visit.startsAt)} with ${visit.staffName}.`} submit="Move the visit" busy={isLoading} error={otherError(error, ["time"])} onSubmit={async () => {
      const [staffId = "", startsAt = ""] = values.slot.split("|");
      if ("data" in (await move({ id: visit.id, staffId, startsAt, version: visit.version }))) onClose();
    }}>
      <TextField label="Day" type="date" min={today()} value={values.day} onChange={(e) => { if (e.target.value) { set("day", e.target.value); set("slot", ""); } }} />
      <SlotPick clinicId={visit.clinicId} staffId="" day={values.day} minutes={visit.minutes} without={visit.id} value={values.slot} onChange={(v) => set("slot", v)} onDay={(d) => { set("day", d); set("slot", ""); }} error={errorOf(error, "time")} />
    </FormDialog>
  );
}
