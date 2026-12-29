"use client";

import { FileText, Printer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Columns, FlowChart, HeatGrid, NameBars, ServerChart, Trend } from "@/components/charts/charts";
import { ChartPanel } from "@/components/charts/parts";
import { BackLink } from "@/components/shared/back-link";
import { Empty, Figure, Figures, Load, Panel, StateTag } from "@/components/shared/bits";
import { ClinicFilter, MonthPick, useClinics } from "@/components/shared/clinic";
import { errorOf, FormDialog, otherError, PickField, useForm } from "@/components/shared/form";
import { Count } from "@/components/shared/pieces";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, minutes, share } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { kindName, KINDS, picks, REPORT_KINDS, REPORTS } from "@/lib/names";
import { addDays, addMonths, date, lastMonth, minuteText, monthName, today, weekdayFull, weekdayName } from "@/lib/time";
import type { HeatCell } from "@/lib/types";
import { api } from "@/store/api";

const lastDay = (month: string) => addDays(`${addMonths(month, 1)}-01`, -1);

export function Analytics() {
  const [month, setMonth] = useParam("month", lastMonth());
  const [clinic, setClinic] = useParam("clinic", "");
  const range = { from: `${month}-01`, to: lastDay(month) < today() ? lastDay(month) : today(), clinic };
  const flow = api.useFlowQuery(range);
  const pulse = api.usePulseQuery(range);
  const f = flow.data;
  return (
    <Section part="Reports" title={f ? (f.booked ? `${share(f.seen / f.booked)} of the booked visits took place` : "No visits in this month") : "Analytics"} note={f && `${count(f.noShow)} patients did not come, ${count(f.cancelled)} cancelled, ${count(f.leftEarly)} left before they were seen.`} action={<><MonthPick value={month} onChange={setMonth} /><ClinicFilter value={clinic} onChange={setClinic} /></>}>
      <Load q={flow}>
        {(d) => d.booked ? (
          <>
            <Figures>
              <Figure label="Booked" value={<Count value={d.booked} format={count} />}>{d.daysAhead.toFixed(0)} days ahead on average</Figure>
              <Figure label="Wait" value={minutes(d.wait)}>From check-in to the room</Figure>
              <Figure label="In the room" value={minutes(d.minutes)}>On average</Figure>
              <Figure label="Booked again" value={<Count value={d.bookedAgain} format={count} />}>After they did not come</Figure>
            </Figures>
            <ChartPanel className="mb-4" title="The way of a booking" note="From how it was asked for to what became of it" numbers={{ head: ["Step", "Visits"], rows: [["Booked", d.booked], ["Came", d.arrived], ["Seen", d.seen], ["Did not come", d.noShow], ["Cancelled", d.cancelled], ["Left early", d.leftEarly], ["Need a follow-up", d.followUp]] }}><FlowChart flow={d} className="h-96" /></ChartPanel>
          </>
        ) : <Empty title="Nothing to count">Pick an earlier month.</Empty>}
      </Load>
      {!!f?.booked && (
        <Load q={pulse}>
          {(p) => {
            const worst = p.heat.reduce<HeatCell | undefined>((w, c) => (c.visits > 5 && c.wait > (w?.wait ?? 0) ? c : w), undefined);
            const days = p.noShowDays.filter((s) => s.other > 0);
            const all = days.reduce((n, s) => n + s.value * s.other, 0) / (days.reduce((n, s) => n + s.other, 0) || 1);
            const bad = days.reduce((a, b) => (b.value > a.value ? b : a), days[0]);
            return (
              <div className="grid gap-4 xl:grid-cols-2">
                <ChartPanel title={worst ? `The longest waits are on ${weekdayFull(worst.weekday)} at ${minuteText(worst.hour * 60)}` : "Waiting time"} note="Minutes from check-in to the room, by weekday and hour" numbers={{ head: ["Day", "Hour", "Wait", "Visits"], rows: p.heat.map((c) => [weekdayName(c.weekday), minuteText(c.hour * 60), minutes(c.wait), c.visits]) }}><HeatGrid cells={p.heat} /></ChartPanel>
                {bad && <ChartPanel title={`Most no-shows are on ${weekdayFull(bad.key)}`} note="Share of booked visits, the last twelve months" numbers={{ head: ["Day", "Did not come"], rows: days.map((s) => [weekdayName(s.key), share(s.value, 1)]) }}><Columns name="Did not come" rows={days.map((s) => ({ label: weekdayName(s.key), value: s.value }))} format={(n) => share(n, 1)} average={all} mark={weekdayName(bad.key)} className="h-64" /></ChartPanel>}
                <ChartPanel title="Patients seen each month" numbers={{ head: ["Month", "Seen", "Did not come"], rows: p.trend.map((t) => [monthName(t.key), t.value, t.other]) }}><Trend name="Seen" rows={p.trend.map((t) => ({ key: t.key, value: t.value }))} className="h-64" domain={[0, "auto"]} /></ChartPanel>
                <Panel title="What patients come for"><NameBars rows={f.kinds.map((k) => ({ name: kindName(k.key), value: k.value, text: count(k.value), color: KINDS[k.key]?.color }))} /></Panel>
              </div>
            );
          }}
        </Load>
      )}
    </Section>
  );
}

export function Written() {
  const q = api.useReportsQuery();
  const [adding, setAdding] = useState(false);
  const { nameOf } = useClinics();
  const can = useCan();
  return (
    <Section part="Reports" title="Written reports" note="Suture writes a draft from the numbers. A person reads it and approves it, then it doesn’t change any more." action={can("reports", "edit") && <Button size="lg" onClick={() => setAdding(true)}>Write a report</Button>}>
      <Load q={q}>{(d) => d.rows.length ? <ul className="overflow-hidden rounded-xl border bg-sheet">{d.rows.map((r) => <li key={r.id} className="relative flex flex-wrap items-center gap-x-5 gap-y-2 border-b p-4 last:border-0 hover:bg-muted sm:px-5"><FileText className="size-5 text-green max-sm:hidden" aria-hidden /><span className="min-w-0 flex-1 basis-64"><Link href={`/app/reports/${r.id}`} className="font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{r.title}</Link><span className="mt-0.5 line-clamp-2 text-sm text-soft">{r.summary}</span></span><span className="text-xs text-soft">{r.clinicId ? nameOf(r.clinicId) : "All clinics"}, {date(r.writtenAt)}</span><StateTag of={REPORTS} value={r.status} /></li>)}</ul> : <Empty title="No report yet">Pick a month, and Suture writes the first draft.</Empty>}</Load>
      {adding && <WriteForm onClose={() => setAdding(false)} />}
    </Section>
  );
}
function WriteForm({ onClose }: { onClose: () => void }) {
  const [write, { isLoading, error }] = api.useWriteReportMutation();
  const { options } = useClinics();
  const router = useRouter();
  const { values, set } = useForm({ kind: "MONTH", month: lastMonth(), clinicId: "all" });
  return (
    <FormDialog open onClose={onClose} title="Write a report" submit="Write the draft" busy={isLoading} error={otherError(error, ["kind", "month"])} onSubmit={async () => { const r = await write({ ...values, clinicId: values.clinicId === "all" ? "" : values.clinicId }); if (r.data) router.push(`/app/reports/${r.data.id}`); }}>
      <PickField label="Kind" value={values.kind} onChange={(v) => set("kind", v)} hint={REPORT_KINDS[values.kind].about} options={picks(REPORT_KINDS)} error={errorOf(error, "kind")} />
      <PickField label="Month" value={values.month} onChange={(v) => set("month", v)} options={Array.from({ length: 12 }, (_, i) => addMonths(today(), -i)).map((m) => ({ value: m, label: monthName(m) }))} error={errorOf(error, "month")} />
      <PickField label="Clinic" value={values.clinicId} onChange={(v) => set("clinicId", v)} options={[{ value: "all", label: "All clinics" }, ...options]} />
    </FormDialog>
  );
}
export function ReportPage({ id }: { id: string }) {
  const q = api.useReportQuery(id);
  const [approve, { isLoading }] = api.useApproveReportMutation();
  const [drop, dropping] = api.useDropReportMutation();
  const router = useRouter();
  const { nameOf } = useClinics();
  const can = useCan();
  return (
    <>
      <BackLink href="/app/reports/written">Written reports</BackLink>
      <Load q={q}>
        {(r) => (
          <article className="mx-auto max-w-4xl rounded-xl border bg-sheet px-5 py-7 sm:px-12 sm:py-12 print:border-0 print:p-0">
            <header className="border-b pb-7">
              <div className="mb-5 flex flex-wrap items-center gap-2" data-no-print>
                <StateTag of={REPORTS} value={r.status} />
                <span className="flex-1" />
                <Button variant="ghost" onClick={() => window.print()}><Printer />Print</Button>
                {r.status === "DRAFT" && can("reports", "edit") && <><Button variant="ghost" disabled={dropping.isLoading} onClick={async () => { if (await act(drop(r.id), "Draft thrown away")) router.push("/app/reports/written"); }}><Trash2 />Throw away</Button><Button disabled={isLoading} onClick={() => act(approve(r.id), "Approved")}>Approve</Button></>}
              </div>
              <h1 className="say text-4xl leading-[1.08] sm:text-5xl">{r.title}</h1>
              <p className="mt-4 text-lg">{r.summary}</p>
              <p className="mt-4 text-sm text-soft">{r.clinicId ? nameOf(r.clinicId) : "All clinics"}. Written for {r.writtenBy} on {date(r.writtenAt)}.{r.approvedBy && ` Approved by ${r.approvedBy} on ${date(r.approvedAt)}.`}</p>
            </header>
            {r.parts.map((p) => (
              <section key={p.title} className="break-inside-avoid border-b py-8 last:border-0 last:pb-0">
                <h2 className="say text-2xl">{p.title}</h2>
                <p className="mt-2 max-w-[68ch]">{p.text}</p>
                {p.facts.length > 0 && <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">{p.facts.map((f) => <div key={f.label}><dt className="text-sm text-soft">{f.label}</dt><dd className="numeral text-2xl">{f.value}</dd>{f.note && <dd className="text-xs text-soft">{f.note}</dd>}</div>)}</dl>}
                {p.chart && <div className="mt-6"><h3 className="mb-3 text-sm font-medium">{p.chart.title}</h3><ServerChart chart={p.chart} /></div>}
              </section>
            ))}
          </article>
        )}
      </Load>
    </>
  );
}
