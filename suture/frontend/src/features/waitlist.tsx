"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { LoadChart } from "@/components/charts/charts";
import { Empty, Filter, Load, Panel, Person, Tag } from "@/components/shared/bits";
import { BookDialog, PatientPick, type Who } from "@/components/shared/booking";
import { ClinicFilter, useClinics } from "@/components/shared/clinic";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { act } from "@/lib/act";
import { plural, share } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { kindName, KINDS, picks } from "@/lib/names";
import { clock, dayLong, dayShort, dayTitle } from "@/lib/time";
import type { LoadDay, WaitingRow } from "@/lib/types";
import { api } from "@/store/api";

export function Waitlist() {
  const [clinic, setClinic] = useParam("clinic", "");
  const q = api.useWaitingQuery(clinic);
  const { nameOf } = useClinics();
  const [drop, { isLoading }] = api.useDropWaitingMutation();
  const [book, setBook] = useState<WaitingRow | null>(null);
  const [adding, setAdding] = useState(false);
  const can = useCan();
  const edit = can("schedule", "edit");
  return (
    <Section part="Appointments" title={q.data ? (q.data.rows.length ? `${plural(q.data.rows.length, "patient waits", "patients wait")} for a free time` : "Nobody waits for a time") : "Waitlist"} note="Who asked for an earlier visit, longest first. A thin day can be filled from here in one go." action={edit && <Button size="lg" onClick={() => setAdding(true)}><Plus />Add to the waitlist</Button>}>
      <div className="mb-3"><ClinicFilter value={clinic} onChange={setClinic} /></div>
      <Load q={q}>
        {({ rows }) => rows.length ? (
          <ul className="overflow-hidden rounded-xl border bg-sheet">
            {rows.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-3 py-2.5 text-sm last:border-0 sm:px-4">
                <Person name={w.patientName} sub={w.patientPhone} className="min-w-0 flex-1 basis-52" />
                <span className="basis-40 max-sm:basis-auto"><span className="block">{kindName(w.kind)}</span><span className="text-xs text-soft">{nameOf(w.clinicId)}, {w.minutes} min</span></span>
                <span className="basis-44 max-sm:basis-auto"><span className="block">{w.wants}</span><span className="text-xs text-soft">since {dayShort(w.since)}</span></span>
                {edit && <span className="flex gap-1"><Button variant="outline" onClick={() => setBook(w)}>Find a time</Button><Button variant="ghost" size="icon" disabled={isLoading} aria-label={`Take ${w.patientName} off the list`} onClick={() => act(drop(w.id), `${w.patientName} is off the list`)}><Trash2 /></Button></span>}
              </li>
            ))}
          </ul>
        ) : <Empty title="The list is empty">When somebody wants an earlier time, add them here.</Empty>}
      </Load>
      {book && <BookDialog start={{ who: { id: book.patientId, name: book.patientName, phone: book.patientPhone, clinicId: book.clinicId }, kind: book.kind, clinicId: book.clinicId, waitingId: book.id }} onClose={() => setBook(null)} />}
      {adding && <AddDialog onClose={() => setAdding(false)} />}
    </Section>
  );
}

function AddDialog({ onClose }: { onClose: () => void }) {
  const { clinics, options } = useClinics();
  const [who, setWho] = useState<Who | null>(null);
  const { values, set, text } = useForm({ kind: "FOLLOW_UP", clinicId: clinics[0]?.id ?? "", wants: "" });
  const [add, { isLoading, error }] = api.useAddWaitingMutation();
  return (
    <FormDialog open onClose={onClose} title="Add to the waitlist" submit="Add" busy={isLoading} error={otherError(error, ["patient", "kind", "clinic", "wants"])} onSubmit={async () => {
      if ("data" in (await add({ patientId: who?.id ?? "", patientName: who?.name ?? "", patientPhone: who?.phone ?? "", ...values, minutes: KINDS[values.kind].minutes }))) onClose();
    }}>
      <PatientPick value={who} onChange={(w) => { setWho(w); if (w) set("clinicId", w.clinicId); }} error={errorOf(error, "patient")} />
      <PickField label="Kind of visit" value={values.kind} onChange={(v) => set("kind", v)} options={picks(KINDS)} />
      <PickField label="Clinic" value={values.clinicId} onChange={(v) => set("clinicId", v)} options={options} />
      <TextField label="When it suits them" placeholder="Mornings, or any day this week" error={errorOf(error, "wants")} {...text("wants")} />
    </FormDialog>
  );
}

const thin = (d: LoadDay) => d.usual > 0 && d.booked < d.usual * 0.6;
/** How full the next two weeks are, and a plan for the thin days. */
export function LoadPage() {
  const { clinics, options } = useClinics();
  const q = api.useLoadQuery("");
  const [clinicParam, setClinic] = useParam("clinic", "");
  const [dayParam, setDay] = useParam("day", "");
  const thinnest = q.data?.days.filter(thin).sort((a, b) => a.booked / a.usual - b.booked / b.usual)[0];
  const clinic = clinicParam || thinnest?.clinicId || clinics[0]?.id || "";
  const name = clinics.find((c) => c.id === clinic)?.name ?? "";
  const can = useCan();
  return (
    <Load q={q}>
      {(d) => {
        const days = d.days.filter((x) => x.clinicId === clinic);
        const low = days.filter(thin);
        const day = days.find((x) => x.day === dayParam) ?? low[0];
        return (
          <Section part="Appointments" title={low.length ? `${name} has room on ${low.length === 1 ? dayLong(low[0].day) : `${low.length} days`}` : `${name} is booked as usual`} note="Booked visits against what the same weekday usually has.">
            <div className="mb-3"><Filter label="Clinic" value={clinic} onChange={(v) => { setClinic(v); }} options={options} /></div>
            <div className="grid items-start gap-4 xl:grid-cols-[1.4fr_1fr]">
              <Panel title="The next two weeks" note="The band is what is usual. Pick a day to fill it."><LoadChart days={days} onPick={setDay} className="h-72" /></Panel>
              {day && <FillPanel key={clinic + day.day} day={day} name={name} edit={can("schedule", "edit")} />}
            </div>
          </Section>
        );
      }}
    </Load>
  );
}

function FillPanel({ day: d, name, edit }: { day: LoadDay; name: string; edit: boolean }) {
  const [fill, plan] = api.useFillMutation();
  const [apply, applying] = api.useFillMutation();
  const [left, setLeft] = useState<string[]>([]);
  const body = { clinicId: d.clinicId, day: d.day };
  const steps = plan.data?.steps ?? [];
  const chosen = steps.filter((s) => !left.includes(s.who.id));
  return (
    <Panel title={dayLong(d.day)} note={`${d.booked} booked at ${name}. Usual for this weekday: ${d.low} to ${d.high}.`} action={thin(d) ? <Tag tone="warn">Thin</Tag> : <Tag tone="good">Fine</Tag>}>
      {applying.data ? (
        <div className="grid gap-2 text-sm"><p className="say text-2xl">{plural(applying.data.booked, "visit is", "visits are")} booked</p><p className="text-soft">Give the patients a call to tell them. Their numbers are in the calendar.</p></div>
      ) : !plan.data ? (
        <>
          <p className="text-sm text-soft">Suture can lay the waitlist of {name} into the free times of this day. You see the plan first. Nothing is booked before you say so.</p>
          {edit && <Button className="mt-4" size="lg" disabled={plan.isLoading} onClick={() => fill({ ...body, apply: false })}>Make a plan</Button>}
        </>
      ) : !steps.length ? <p className="text-sm text-soft">Nobody on the waitlist of {name} fits into this day.</p> : (
        <>
          <p className="mb-2 text-sm text-soft">{plural(plan.data.openSlots, "time is", "times are")} free. These patients fit:</p>
          <ul className="max-h-80 overflow-y-auto">
            {steps.map(({ who, slot }) => {
              const on = !left.includes(who.id);
              return <li key={who.id} className={cn("border-b last:border-0", !on && "opacity-50")}><label className="flex cursor-pointer items-center gap-3 py-2 text-sm"><Checkbox checked={on} onCheckedChange={() => setLeft(on ? [...left, who.id] : left.filter((x) => x !== who.id))} /><span className="figure w-16 shrink-0">{clock(slot.startsAt)}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{who.patientName}</span><span className="block truncate text-xs text-soft">{kindName(who.kind)} with {slot.staffName}. {who.wants}</span></span></label></li>;
            })}
          </ul>
          <Button className="mt-4 w-full" size="lg" disabled={!chosen.length || applying.isLoading} onClick={() => act(apply({ ...body, apply: true, waitingIds: chosen.map((s) => s.who.id) }))}>Book {plural(chosen.length, "visit")}</Button>
          <p className="mt-2 text-xs text-soft">{dayTitle(d.day)} would then be at {share((d.booked + chosen.length) / (d.usual || 1))} of the usual.</p>
        </>
      )}
    </Panel>
  );
}
