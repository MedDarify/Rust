"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Person } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { usd } from "@/lib/format";
import { useCalm } from "@/lib/hooks";
import { addDays, clock, dayOf, dayTitle, today, weekday, WEEKDAYS } from "@/lib/time";
import type { Lists } from "@/lib/types";
import { api } from "@/store/api";

export type Pick = { id: string; name: string };

/** Finds one patient by name or MRN. */
export function PatientPick({ value, onChange, error, inside }: { value: Pick | null; onChange: (p: Pick | null) => void; error?: string; inside?: boolean }) {
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim(), 180);
  const { currentData } = api.usePatientsQuery({ q: calm, show: inside ? "inside" : "all", page: 0 }, { skip: !!value || calm.length < 2 });
  if (value) return (
    <div className="grid gap-1.5">
      <p className="text-sm font-medium">Patient</p>
      <div className="flex items-center justify-between rounded-xl bg-muted p-2.5"><Person name={value.name} /><Button type="button" variant="ghost" size="icon" aria-label="Pick someone else" onClick={() => onChange(null)}><X /></Button></div>
    </div>
  );
  return (
    <div>
      <TextField label="Patient" type="search" placeholder="Name or MRN" autoFocus value={q} onChange={(e) => setQ(e.target.value)} error={error} />
      {calm.length > 1 && currentData && (
        <ul className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border p-1">
          {currentData.patients.slice(0, 8).map((p) => <li key={p.id}><button type="button" onClick={() => onChange(p)} className="ring-focus w-full rounded-lg p-1.5 text-left hover:bg-muted"><Person name={p.name} sub={`${p.mrn}, ${p.age} years`} /></button></li>)}
          {currentData.patients.length === 0 && <li className="px-2.5 py-2 text-sm text-soft">Nobody matches. Check the spelling.</li>}
        </ul>
      )}
    </div>
  );
}

/** Seven days and the free times of the picked one. */
function SlotPick({ doctorId, kind, lists, value, onChange, error }: { doctorId: string; kind: string; lists: Lists; value: string; onChange: (startsAt: string) => void; error?: string }) {
  const start = value ? dayOf(value) : today();
  const [from, setFrom] = useState(start < today() ? today() : start);
  const [day, setDay] = useState(from);
  const doctor = lists.doctors.find((d) => d.id === doctorId);
  const { currentData, isFetching } = api.useSlotsQuery({ doctorId, day, kind }, { skip: !doctorId || !kind });
  if (!doctor || !kind) return <p className="rounded-xl bg-muted px-4 py-6 text-center text-sm text-soft">Pick a doctor and a kind of visit to see the free times.</p>;
  return (
    <div>
      <div className="flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" aria-label="A week earlier" disabled={from <= today()} onClick={() => { const f = addDays(from, -7) < today() ? today() : addDays(from, -7); setFrom(f); setDay(f); }}><ChevronLeft /></Button>
        <div role="radiogroup" aria-label="Day" className="grid flex-1 grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
            const works = doctor.workDays.includes(weekday(d));
            return (
              <button key={d} type="button" role="radio" aria-checked={d === day} aria-label={`${dayTitle(d)}${works ? "" : ", no clinic"}`} onClick={() => setDay(d)} className={cn("ring-focus grid justify-items-center rounded-xl py-1.5 text-xs", d === day ? "bg-bar text-white" : works ? "bg-muted hover:bg-well" : "text-soft opacity-60 hover:bg-muted")}>
                <span>{WEEKDAYS[weekday(d)]}</span><span className="figure text-base leading-5 font-semibold">{Number(d.slice(8))}</span>
              </button>
            );
          })}
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="A week later" onClick={() => { const f = addDays(from, 7); setFrom(f); setDay(f); }}><ChevronRight /></Button>
      </div>
      <div className={cn("mt-3 max-h-44 min-h-24 overflow-y-auto", isFetching && "opacity-60")}>
        {currentData?.slots.length ? (
          <div role="radiogroup" aria-label={`Free times on ${dayTitle(day)}`} className="grid grid-cols-3 gap-1.5 p-0.5 sm:grid-cols-5">
            {currentData.slots.map((s) => <button key={s} type="button" role="radio" aria-checked={s === value} onClick={() => onChange(s)} className={cn("ring-focus figure h-9 rounded-full text-sm", s === value ? "glow font-semibold text-white" : "bg-muted hover:bg-well")}>{clock(s)}</button>)}
          </div>
        ) : currentData ? <p className="py-6 text-center text-sm text-soft">{currentData.works ? "Everything is taken on this day." : `${doctor.name} has no clinic on this day.`}</p> : <p className="py-6 text-center text-sm text-soft">Looking for free times…</p>}
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-destructive">{error}</p>}
    </div>
  );
}

type Start = {
  patient?: Pick;
  doctorId?: string;
  startsAt?: string;
  kind?: string;
  /** Moves this visit instead of booking a new one. */
  moveId?: string;
  /** Books this person from the waitlist. */
  waiting?: { id: string; departmentId: string };
};

/** Books a visit, moves one, or books someone from the waitlist: all three pick a doctor and a free time. */
export function BookingDialog({ start = {}, onClose }: { start?: Start; onClose: () => void }) {
  const { data: lists } = api.useListsQuery();
  const [book, booking] = api.useBookMutation();
  const [move, moving] = api.useMoveVisitMutation();
  const [bookWaiting, waiting] = api.useBookWaitingMutation();
  const [patient, setPatient] = useState<Pick | null>(start.patient ?? null);
  const [doctorId, setDoctor] = useState(start.doctorId ?? "");
  const [kind, setKind] = useState(start.kind ?? "");
  const [startsAt, setStartsAt] = useState(start.startsAt ?? "");
  const [reason, setReason] = useState("");
  const fixed = !!start.moveId || !!start.waiting;
  const { isLoading, error } = start.moveId ? moving : start.waiting ? waiting : booking;
  const doctors = (lists?.doctors ?? []).filter((d) => !start.waiting || d.departmentId === start.waiting.departmentId);
  const department = (id: string) => lists?.departments.find((d) => d.id === id)?.name;
  const verb = start.moveId ? "Move the visit" : "Book the visit";
  async function save() {
    const time = { doctorId, startsAt };
    const r = start.moveId ? await move({ id: start.moveId, ...time }) : start.waiting ? await bookWaiting({ id: start.waiting.id, ...time }) : await book({ patientId: patient?.id ?? "", kind, reason, ...time });
    if ("data" in r) {
      toast.success(`${start.moveId ? "Moved to" : "Booked for"} ${dayTitle(dayOf(startsAt))}, ${clock(startsAt)}`);
      onClose();
    }
  }
  return (
    <FormDialog open wide onClose={onClose} title={start.moveId ? `Move the visit of ${patient?.name}` : start.waiting ? `Book ${patient?.name}` : "Book a visit"} note={fixed ? kind : undefined} submit={verb} busy={isLoading || !startsAt} error={otherError(error, ["patientId", "doctorId", "kind", "startsAt", "reason"])} onSubmit={save}>
      {!fixed && <PatientPick value={patient} onChange={setPatient} error={errorOf(error, "patientId")} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {!fixed && <PickField label="Kind of visit" value={kind} onChange={(v) => { setKind(v); setStartsAt(""); }} options={(lists?.visitKinds ?? []).map((k) => ({ value: k.name, label: `${k.name}, ${k.minutes} min, ${usd(k.cents)}` }))} error={errorOf(error, "kind")} />}
        <PickField label="Doctor" value={doctorId} onChange={(v) => { setDoctor(v); setStartsAt(""); }} options={doctors.map((d) => ({ value: d.id, label: `${d.name}, ${department(d.departmentId)}` }))} error={errorOf(error, "doctorId")} />
      </div>
      {lists && <SlotPick key={doctorId} doctorId={doctorId} kind={kind} lists={lists} value={startsAt} onChange={setStartsAt} error={errorOf(error, "startsAt")} />}
      {!fixed && <TextField label="Reason" hint="Optional. The doctor sees it before the visit." value={reason} onChange={(e) => setReason(e.target.value)} error={errorOf(error, "reason")} />}
    </FormDialog>
  );
}
