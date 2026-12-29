"use client";

import { ArrowRight, CloudOff } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { MoneyTree } from "@/components/charts/tree";
import { Change, Figure, Figures, Load, PageHead, Panel } from "@/components/shared/bits";
import { ClinicFilter, MonthPick, useClinics } from "@/components/shared/clinic";
import { Count, Rise } from "@/components/shared/pieces";
import { Button } from "@/components/ui/button";
import { change, count, firstName, minutes, plural, share, usd, usdShort } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { lastMonth, monthName } from "@/lib/time";
import type { Finding, Home } from "@/lib/types";
import { api } from "@/store/api";
import { DenialThread, treeOf } from "./money-parts";

export function Overview() {
  const [month, setMonth] = useParam("month", lastMonth());
  const [clinic, setClinic] = useParam("clinic", "");
  const q = api.useHomeQuery({ month, clinic });
  return <Load q={q} rows={4}>{(home) => <Page home={home} month={month} clinic={clinic} tools={<>{home.money && <MonthPick value={month} onChange={setMonth} />}<ClinicFilter value={clinic} onChange={setClinic} /></>} />}</Load>;
}

function Page({ home, month, clinic, tools }: { home: Home; month: string; clinic: string; tools: React.ReactNode }) {
  const { data: me } = api.useMeQuery();
  const { money, pulse, patients, work, findings } = home;
  const open = findings?.open.filter((f) => !clinic || !f.clinicId || f.clinicId === clinic) ?? [];
  const top = open[0];
  return (
    <>
      {home.missing.length > 0 && <p role="status" className="mb-5 flex items-center gap-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn-ink"><CloudOff className="size-4 shrink-0" aria-hidden />One part of Suture does not answer right now, so this page is not complete.</p>}
      {top ? <Headline finding={top} tools={tools} /> : <PageHead title={pulse ? `${plural(pulse.bookedToday, "visit")} today, ${count(pulse.seenToday)} of them finished` : `Hello ${firstName((me?.user.name ?? "").replace("Dr. ", ""))}`} note={pulse && pulse.waitToday > 0 ? `Patients waited ${minutes(pulse.waitToday)} on average.` : undefined}>{tools}</PageHead>}
      <Numbers home={home} month={month} clinic={clinic} />
      {money && <Rise i={1}><Panel className="mb-4" title={`Where the money of ${monthName(month)} is`} note="Visits of this month, at the price the payers agreed to. Pick a part to take it apart."><MoneyTree key={month + clinic} root={treeOf(money, clinic)} start={["open", "denied"]} /></Panel></Rise>}
      <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
        <div className="grid content-start gap-4">
          {pulse && <ClinicTable home={home} />}
          {!money && patients && <Panel title="Patients"><p className="text-sm text-soft">{count(patients.active)} of {count(patients.total)} patients were seen in the last year. {plural(patients.fresh, "is", "are")} new.</p><Button className="mt-4" variant="outline" nativeButton={false} render={<Link href="/app/patients" />}>Open the directory</Button></Panel>}
        </div>
        <div className="grid content-start gap-4">
          {money && <DenialThread flow={money.flow} month={month} />}
          {open.length > 1 && <Panel title="Also found"><ul className="-mx-2 grid">{open.slice(1, 5).map((f) => <li key={f.id}><Link href={`/app/intelligence/${f.id}`} className="ring-focus flex items-baseline justify-between gap-4 rounded-lg p-2 text-sm hover:bg-muted"><span>{f.title}</span><span className="figure shrink-0 text-soft">{f.impact}</span></Link></li>)}</ul></Panel>}
          {work && !money && <NotesPanel home={home} />}
        </div>
      </div>
    </>
  );
}

/** The most important finding is the title of the page. */
function Headline({ finding: f, tools }: { finding: Finding; tools: React.ReactNode }) {
  const page = `/app/intelligence/${f.id}`;
  return (
    <header className="mb-6">
      <div className="mb-5 flex flex-wrap items-center gap-2">{tools}</div>
      <h1 className="say max-w-[24ch] text-[2rem] leading-[1.08] sm:text-[3rem]">{f.title}</h1>
      <p className="mt-3 max-w-[64ch] text-soft sm:text-lg">{f.summary}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button size="lg" nativeButton={false} render={<Link href={page} />}>{f.action || "Look at it"}</Button>
        <Button size="lg" variant="ghost" nativeButton={false} render={<Link href="/app/intelligence/ask" />}>Ask a question</Button>
      </div>
    </header>
  );
}

function Numbers({ home: { money, pulse, patients, work }, month, clinic }: { home: Home; month: string; clinic: string }) {
  const at = clinic ? `clinic=${clinic}` : "";
  const sum = (key: "allowed" | "paid" | "denied" | "claims" | "denials") => money?.cells.reduce((n, c) => n + c[key], 0) ?? 0;
  const tiles = [
    money && <Figure key="paid" label={`Collected for ${monthName(month)}`} href="/app/billing/revenue" value={<Count value={sum("paid")} format={usdShort} />}><Change value={change(sum("paid"), money.paidBefore)} /> from the month before</Figure>,
    money && <Figure key="denied" label="Refused by payers" href={`/app/billing/claims?status=DENIED${at && `&${at}`}`} value={<Count value={sum("denied")} format={usdShort} />}>{plural(sum("denials"), "claim")}, {money.deniedBefore} the month before</Figure>,
    money && <Figure key="draft" label="Never sent" href={`/app/billing/claims?status=DRAFT${at && `&${at}`}`} value={<Count value={money.draftCents} format={usdShort} />}>{plural(money.drafts, "claim waits", "claims wait")} to be sent</Figure>,
    pulse && <Figure key="today" label="Visits today" href={`/app/appointments${at && `?${at}`}`} value={<Count value={pulse.bookedToday} format={count} />}>{pulse.seenToday} finished, {minutes(pulse.waitToday)} wait</Figure>,
    !money && patients && <Figure key="overdue" label="Overdue for a visit" href="/app/patients?state=OVERDUE" value={<Count value={patients.overdue} format={count} />}>Their follow-up day has passed</Figure>,
    !money && work && <Figure key="notes" label="Notes to sign" href="/app/clinical" value={<Count value={work.openTotal} format={count} />}>The oldest is {plural(work.oldestDays, "day")} old</Figure>,
    !money && patients && <Figure key="new" label="New patients" href="/app/patients?state=NEW" value={<Count value={patients.fresh} format={count} />}>In the last 60 days</Figure>,
  ].filter(Boolean);
  return <Rise><Figures className={cn(tiles.length === 3 && "grid-cols-1 sm:grid-cols-3 xl:grid-cols-3", tiles.length < 3 && "xl:grid-cols-2")}>{tiles.slice(0, 4)}</Figures></Rise>;
}

function ClinicTable({ home: { pulse, money, work } }: { home: Home }) {
  const { clinics } = useClinics();
  const can = useCan();
  if (!pulse) return null;
  const paid = (id: string) => money?.cells.filter((c) => c.clinicId === id).reduce((n, c) => n + c.paid, 0) ?? 0;
  const rows = clinics.map((c) => ({ ...c, n: pulse.clinics.find((x) => x.clinicId === c.id), b: pulse.before.find((x) => x.clinicId === c.id) })).filter((r) => r.n);
  const worst = Math.max(...rows.map((r) => r.n!.wait));
  return (
    <Panel title="The clinics" note="The last 30 days against the 30 before" action={can("locations") && <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/app/locations" />}>Compare<ArrowRight /></Button>}>
      <table className="w-full text-sm">
        <thead className="border-b text-left text-xs text-soft"><tr>{["Clinic", ...(money ? ["Collected"] : []), "Seen", "Wait", "On time", "No-shows"].map((h, i) => <th key={h} scope="col" className={cn("pb-2 font-medium", i && "pl-2 text-right", h === "On time" && "max-sm:hidden")}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b last:border-0">
              <th scope="row" className="py-2.5 text-left font-medium">{can("locations") ? <Link href={`/app/locations/${r.id}`} className="ring-focus rounded-sm underline-offset-4 hover:underline">{r.name}</Link> : r.name}</th>
              {money && <td className="figure pl-2 text-right" title={usd(paid(r.id))}>{usdShort(paid(r.id))}</td>}
              <td className="figure pl-2 text-right">{count(r.n!.seen)}</td>
              <td className={cn("figure pl-2 text-right", r.n!.wait === worst && worst > 20 && "font-semibold text-bad-ink")}>{minutes(r.n!.wait)}</td>
              <td className="figure pl-2 text-right max-sm:hidden">{share(r.n!.onTime)}</td>
              <td className="figure pl-2 text-right">{share(r.n!.noShows / (r.n!.booked || 1), 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {work && money && <p className="mt-3 border-t pt-3 text-sm text-soft">{plural(work.openTotal, "visit note is", "visit notes are")} not signed yet, and their claims wait. <Link href="/app/clinical" className="ring-focus rounded-sm font-medium text-green underline-offset-4 hover:underline">Open the notes</Link></p>}
    </Panel>
  );
}

function NotesPanel({ home: { work } }: { home: Home }) {
  if (!work) return null;
  return (
    <Panel title="Notes that wait for a signature" note={`${work.signedWeek} were signed in the last 7 days`}>
      <ul className="divide-y text-sm">{work.notes.slice(0, 7).map((n) => <li key={n.key} className="flex justify-between py-2"><span>{n.key}</span><span className="figure text-soft">{plural(n.value, "note")}, oldest {plural(n.other, "day")}</span></li>)}</ul>
      <Button className="mt-4" variant="outline" nativeButton={false} render={<Link href="/app/clinical" />}>Open the notes</Button>
    </Panel>
  );
}
