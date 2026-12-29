"use client";

import { Check, FileWarning, Lock, PenLine } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { BackLink } from "@/components/shared/back-link";
import { Choices, Empty, Load, PageHead, Panel, Person, Row, StateTag, Tag } from "@/components/shared/bits";
import { ClinicFilter, useClinics } from "@/components/shared/clinic";
import { Confirm } from "@/components/shared/confirm";
import { AreaField, PickField } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, plural } from "@/lib/format";
import { useCalm, useCan, useParam } from "@/lib/hooks";
import { kindName, NOTES, picks, SERVICES } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { age, ago, clock, date, dayShort, today } from "@/lib/time";
import type { VisitFile } from "@/lib/types";
import { api } from "@/store/api";

type Part = "notes" | "results" | "renewals" | "messages";

export function Clinical() {
  const [part, setPart] = useParam<Part>("part", "notes", ["notes", "results", "renewals", "messages"]);
  const [clinic, setClinic] = useParam("clinic", "");
  const q = api.useWorkQuery({ staff: "", clinic });
  const { nameOf } = useClinics();
  const [see, seeing] = api.useSeeResultMutation();
  const [renew, renewing] = api.useRenewMedicineMutation();
  const can = useCan();
  const edit = can("clinical", "edit");
  const w = q.data;
  return (
    <Section part="Clinical" title={w ? (w.openTotal ? `${plural(w.openTotal, "note is", "notes are")} not signed, the oldest for ${plural(w.oldestDays, "day")}` : "Every note is signed") : "Clinical"} note={w && `A claim can only leave when its note is signed. ${count(w.signedWeek)} were signed in the last 7 days.`} action={<ClinicFilter value={clinic} onChange={setClinic} />}>
      <Choices label="Work" className="mb-3" value={part} onChange={setPart} options={[{ value: "notes", label: "Notes", count: w?.openTotal }, { value: "results", label: "Results", count: w?.results.length }, { value: "renewals", label: "Renewals", count: w?.renewals.length }, { value: "messages", label: "Messages", count: w?.messages.length }]} />
      <Load q={q}>
        {(d) => ({
          notes: d.open.length ? (
            <div className="grid items-start gap-4 xl:grid-cols-[1fr_20rem]">
              <ListTable label="Notes to sign" rows={d.open} href={(v) => `/app/clinical/${v.id}`} small={(v) => <>{v.staffName}, {date(v.at)}</>} columns={[
                { name: "Patient", cell: (v) => <Person name={v.patientName} sub={v.reason || kindName(v.kind)} /> },
                { name: "Written by", from: "md", cell: (v) => v.staffName },
                { name: "Clinic", from: "lg", cell: (v) => nameOf(v.clinicId) },
                { name: "Visit", from: "md", cell: (v) => date(v.at) },
                { name: "Still empty", right: true, cell: (v) => { const n = [v.story, v.findings, v.assessment, v.plan].filter((x) => !x.trim()).length; return n ? <Tag tone="warn">{plural(n, "part")}</Tag> : <Tag tone="good">Ready</Tag>; } },
              ]} />
              <Panel title="Who still has notes"><ul className="divide-y text-sm">{d.notes.map((n) => <li key={n.key} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0"><span className="truncate">{n.label || n.key}</span><span className="figure shrink-0 text-soft">{n.value}, oldest {n.other} d</span></li>)}</ul></Panel>
            </div>
          ) : <Empty title="Every note is signed">New ones show up here when a visit starts.</Empty>,
          results: d.results.length ? (
            <ul className="overflow-hidden rounded-xl border bg-sheet">
              {d.results.map((r) => {
                const out = r.kind === "LAB" && (r.value < r.low || r.value > r.high);
                return <li key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-3 py-2.5 text-sm last:border-0 sm:px-4"><Link href={`/app/patients/${r.patientId}?part=results`} className="ring-focus min-w-0 flex-1 basis-48 rounded-md"><Person name={r.patientName} sub={`taken ${dayShort(r.takenOn)}`} /></Link><span className="min-w-0 basis-64 max-sm:basis-full"><span className="block font-medium">{r.name}</span><span className="block truncate text-xs text-soft">{r.kind === "LAB" ? `Normal is ${r.low} to ${r.high} ${r.unit}` : r.reading || "Reading not written yet"}</span></span>{r.kind === "LAB" ? <span className={cn("figure basis-28", out && "font-semibold text-bad-ink")}>{r.value} {r.unit}{out && <span className="block text-xs font-normal">{r.value > r.high ? "too high" : "too low"}</span>}</span> : <span className="basis-28">{r.flagged && <Tag tone="bad">Look at this</Tag>}</span>}{edit && <Button variant="outline" disabled={seeing.isLoading} onClick={() => act(see(r.id), "Marked as seen")}><Check />Seen</Button>}</li>;
              })}
            </ul>
          ) : <Empty title="Every result was seen" />,
          renewals: d.renewals.length ? (
            <ul className="overflow-hidden rounded-xl border bg-sheet">
              {d.renewals.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-3 py-2.5 text-sm last:border-0 sm:px-4"><Link href={`/app/patients/${m.patientId}`} className="ring-focus min-w-0 flex-1 basis-48 rounded-md"><Person name={m.patientName} /></Link><span className="basis-60 max-sm:basis-full"><span className="block font-medium">{m.name} {m.dose}</span><span className="text-xs text-soft">{m.how}</span></span><span className={cn("basis-32 text-sm", m.runsOut < today() ? "font-medium text-bad-ink" : "text-soft")}>{m.runsOut < today() ? "Ran out" : "Runs out"} {dayShort(m.runsOut)}</span>{edit && <Button variant="outline" disabled={renewing.isLoading} onClick={() => act(renew({ id: m.id, days: 90 }), `${m.name} renewed for 90 days`)}>Renew for 90 days</Button>}</li>)}
            </ul>
          ) : <Empty title="No medicine runs out soon" />,
          messages: d.messages.length ? (
            <ul className="overflow-hidden rounded-xl border bg-sheet">
              {d.messages.map((m) => <li key={m.id} className="border-b last:border-0"><Link href={`/app/patients/${m.patientId}?part=messages`} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2.5 text-sm outline-none hover:bg-muted focus-visible:bg-muted sm:px-4"><Person name={m.patientName} sub={ago(m.at)} className="basis-52" /><span className="min-w-0 flex-1 basis-64">{m.body}</span></Link></li>)}
            </ul>
          ) : <Empty title="No patient waits for an answer" />,
        })[part]}
      </Load>
    </Section>
  );
}

export function VisitNote({ id }: { id: string }) {
  const q = api.useVisitQuery(id);
  return <><BackLink href="/app/clinical">Clinical</BackLink><Load q={q}>{(f) => <Note key={f.visit.id} f={f} />}</Load></>;
}

const PARTS = [["story", "What the patient says", "Story"], ["findings", "What you found", "Findings"], ["assessment", "What you make of it", "Assessment"], ["plan", "What happens next", "Plan"]] as const;

function Note({ f }: { f: VisitFile }) {
  const v = f.visit;
  const can = useCan();
  const signed = v.status === "SIGNED";
  const edit = can("clinical", "edit") && !signed;
  const start = { story: v.story, findings: v.findings, assessment: v.assessment, plan: v.plan, serviceCode: v.serviceCode };
  const [text, setText] = useState(start);
  const calm = useCalm(text, 700);
  const [kept, setKept] = useState(JSON.stringify(start));
  const [save, saving] = api.useSaveNoteMutation();
  const [settle, settling] = api.useSettleMedicineMutation();
  const [sign, signing] = api.useSignVisitMutation();
  const [asks, setAsks] = useState(false);
  const { nameOf } = useClinics();
  const version = v.version;
  const same = JSON.stringify(calm) === kept;
  // The draft is saved by itself, a moment after the last key.
  useEffect(() => {
    const now = JSON.stringify(calm);
    if (!edit || now === kept || saving.isLoading || saving.isError) return;
    void save({ id: v.id, ...calm, version }).then((r) => { if ("data" in r) setKept(now); });
  }, [calm, kept, edit, save, saving.isLoading, saving.isError, v.id, version]);
  // Typing again after a failure tries again.
  const write = (part: Partial<typeof start>) => { if (saving.isError) saving.reset(); setText((t) => ({ ...t, ...part })); };
  const stop = f.mismatches.length > 0 || f.missing.length > 0;
  return (
    <>
      <PageHead title={signed ? `${v.patientName}, ${v.reason.toLowerCase()}` : f.mismatches.length ? "The note and the medicine list don’t agree" : f.missing.length ? `Still empty: ${f.missing.join(", ").toLowerCase()}` : "Ready to sign"} note={`${v.patientName}, ${age(f.patient.born)} years. ${date(v.at)} at ${clock(v.at)}, ${nameOf(v.clinicId)}, ${v.staffName}.`}><StateTag of={NOTES} value={v.status} /></PageHead>
      <div className="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
        <div className="grid gap-4">
          {f.mismatches.map((m) => (
            <section key={m.medicineId} className="rounded-xl border border-warn bg-sheet p-4 sm:p-5">
              <h2 className="flex items-center gap-2 font-semibold"><FileWarning className="size-4.5 text-warn" aria-hidden />{m.name}: which dose is right?</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {[{ name: "Your note says", dose: m.written, note: true, action: "Change the list" }, { name: "The medicine list says", dose: m.listed, note: false, action: "Change the note" }].map((o) => <div key={o.name} className="rounded-lg bg-muted p-3"><p className="text-sm text-soft">{o.name}</p><p className="numeral my-1 text-2xl">{o.dose}</p>{edit && <Button variant="outline" disabled={settling.isLoading} onClick={async () => { const r = await settle({ id: v.id, medicineId: m.medicineId, noteIsRight: o.note }); if ("data" in r && r.data) { const n = r.data.visit; const next = { story: n.story, findings: n.findings, assessment: n.assessment, plan: n.plan, serviceCode: n.serviceCode }; setKept(JSON.stringify(next)); setText(next); } }}>{o.dose} is right. {o.action}</Button>}</div>)}
              </div>
            </section>
          ))}
          <Panel>
            {signed || !edit ? (
              <div className="grid gap-5">{PARTS.map(([k, label]) => <div key={k}><h2 className="text-sm text-soft">{label}</h2><p className="mt-1 max-w-[70ch] whitespace-pre-line">{v[k] || "Nothing written"}</p></div>)}<dl className="border-t pt-2"><Row label="Service">{SERVICES[v.serviceCode] ?? v.serviceCode}</Row></dl></div>
            ) : (
              <div className="grid gap-5">
                {PARTS.map(([k, label, short]) => <AreaField key={k} label={label} value={text[k]} onChange={(e) => write({ [k]: e.target.value })} className={cn(f.missing.includes(short) && !text[k].trim() && "border-l-2 border-warn pl-3")} rows={3} />)}
                <PickField label="Service on the claim" className="max-w-sm" value={text.serviceCode} onChange={(serviceCode) => write({ serviceCode })} options={picks(SERVICES)} />
              </div>
            )}
          </Panel>
          {signed ? <p className="flex items-center gap-2 text-sm text-soft"><Lock className="size-4" aria-hidden />Signed by {v.signedBy} on {date(v.signedAt)}. A signed note can’t change.</p> : edit && (
            <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-sheet p-3 pl-4 shadow-lg lg:bottom-4">
              <p role="status" className={cn("text-sm", saving.error ? "text-bad-ink" : "text-soft")}>{saving.error ? messageOf(saving.error) : saving.isLoading ? "Saving" : same && saving.data ? "Draft saved" : same ? "The draft saves itself" : "Not saved yet"}</p>
              <Button size="lg" disabled={stop || saving.isLoading || !same || JSON.stringify(text) !== kept} onClick={() => setAsks(true)}><PenLine />Sign the note</Button>
            </div>
          )}
        </div>
        <div className="grid gap-4">
          <Panel title="Patient" action={<Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/app/patients/${v.patientId}`} />}>Open the file</Button>}>
            <Person name={v.patientName} sub={`${f.patient.recordNo}, ${age(f.patient.born)} years`} />
            {f.allergies.length > 0 && <p className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad-ink">Allergic to {f.allergies.map((a) => a.name).join(", ")}</p>}
          </Panel>
          <Panel title="Medicines">{f.medicines.length ? <ul className="divide-y text-sm">{f.medicines.map((m) => <li key={m.id} className="py-2 first:pt-0 last:pb-0"><span className="font-medium">{m.name} {m.dose}</span><span className="block text-xs text-soft">{m.how}</span></li>)}</ul> : <p className="text-sm text-soft">None on the list.</p>}</Panel>
          {f.results.length > 0 && <Panel title="Latest results"><ul className="divide-y text-sm">{f.results.slice(0, 6).map((r) => <li key={r.id} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0"><span>{r.name}<span className="block text-xs text-soft">{dayShort(r.takenOn)}</span></span><span className={cn("figure text-right", r.kind === "LAB" && (r.value < r.low || r.value > r.high) && "font-semibold text-bad-ink")}>{r.kind === "LAB" ? `${r.value} ${r.unit}` : r.flagged ? "Look at this" : "Read"}</span></li>)}</ul></Panel>}
        </div>
      </div>
      <Confirm calm open={asks} onClose={() => setAsks(false)} title="Sign this note?" action="Sign" busy={signing.isLoading} onConfirm={async () => { if (await act(sign(v.id), "Signed. The claim can leave now.")) setAsks(false); }}>After that it can’t change any more, and the claim for {SERVICES[text.serviceCode]?.toLowerCase() ?? "this visit"} can go to the payer.</Confirm>
    </>
  );
}
