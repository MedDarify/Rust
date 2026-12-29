"use client";

import { AlarmClock, Send, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { AgingBars, CohortTable, NameBars, RevenueBands } from "@/components/charts/charts";
import { ChartPanel } from "@/components/charts/parts";
import { MoneyTree } from "@/components/charts/tree";
import { Change, Choices, Empty, Figure, Figures, Filter, Load, Pager, Panel, Person, SearchField, StateTag } from "@/components/shared/bits";
import { BackLink } from "@/components/shared/back-link";
import { ClinicFilter, MonthPick, useClinics } from "@/components/shared/clinic";
import { errorOf, FormDialog, otherError, PickField, SubmitButton, TextField, AreaField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Count } from "@/components/shared/pieces";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { act } from "@/lib/act";
import { centsOf, change, count, moneyText, plural, share, usd, usdShort } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { BATCHES, CLAIMS, DENIALS, DEPOSITS, INVOICES, METHODS, payerName, PAYERS, picks } from "@/lib/names";
import { ago, date, dayFull, dayShort, lastMonth, monthName, today } from "@/lib/time";
import type { Batch, Claim, ClaimFile, DepositFile, Invoice, MoneyMonth } from "@/lib/types";
import { api } from "@/store/api";
import { DenialThread, treeOf } from "./money-parts";

const payers = picks(PAYERS);

/* The month */
export function BillingMonth() {
  const [month, setMonth] = useParam("month", lastMonth());
  const [clinic, setClinic] = useParam("clinic", "");
  const q = api.useMoneyMonthQuery({ month, clinic });
  const m = q.data;
  const sum = (key: "allowed" | "paid" | "denied" | "waiting") => m?.cells.reduce((n, c) => n + c[key], 0) ?? 0;
  const at = clinic ? `&clinic=${clinic}` : "";
  return (
    <Section part="Billing" title={m ? `${share(sum("paid") / (sum("allowed") || 1))} of ${monthName(month)} is collected` : monthName(month)} note="Counted by the day of the visit, at the price the payers agreed to." action={<><MonthPick value={month} onChange={setMonth} /><ClinicFilter value={clinic} onChange={setClinic} /></>}>
      <Load q={q}>
        {(d) => (
          <>
            <Figures>
              <Figure label="Collected" value={<Count value={sum("paid")} format={usdShort} />}><Change value={change(sum("paid"), d.paidBefore)} /> from the month before</Figure>
              <Figure label="Refused" href={`/app/billing/claims?status=DENIED${at}`} value={<Count value={sum("denied")} format={usdShort} />}>{plural(d.cells.reduce((n, c) => n + c.denials, 0), "claim")}, {d.deniedBefore} the month before</Figure>
              <Figure label="With the payers" href={`/app/billing/claims?status=SENT${at}`} value={<Count value={sum("waiting")} format={usdShort} />}>No answer yet</Figure>
              <Figure label="Never sent" href={`/app/billing/claims?status=DRAFT${at}`} value={<Count value={d.draftCents} format={usdShort} />}>{plural(d.drafts, "claim")} of any month</Figure>
            </Figures>
            <Panel className="mb-4" title="Where the money is" note="Pick a part to take it apart. The last step opens the claims."><MoneyTree key={month + clinic} root={treeOf(d, clinic)} start={["open", "denied"]} /></Panel>
            <div className="grid items-start gap-4 xl:grid-cols-[1.3fr_1fr]">
              <RefusalTable m={d} />
              <DenialThread flow={d.flow} month={month} />
            </div>
          </>
        )}
      </Load>
    </Section>
  );
}

/** Which payer refuses how much at which clinic. */
function RefusalTable({ m }: { m: MoneyMonth }) {
  const { clinics } = useClinics();
  const cell = (clinic: string, payer: string) => m.cells.find((c) => c.clinicId === clinic && c.payer === payer);
  const rate = (c?: { claims: number; denials: number }) => (c?.claims ? c.denials / c.claims : 0);
  const rows = clinics.filter((c) => m.cells.some((x) => x.clinicId === c.id));
  const cols = m.payers.filter((p) => p.code !== "SELF");
  return (
    <Panel title="Refused claims by clinic and payer" note="Share of the claims that came back unpaid. Pick a cell to see them.">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Refused claims by clinic and payer">
        <table className="w-full min-w-[30rem] border-separate border-spacing-1 text-sm">
          <thead><tr className="text-xs text-soft"><th scope="col" className="text-left font-medium">Clinic</th>{cols.map((p) => <th key={p.code} scope="col" className="px-1 pb-1 font-medium">{p.name}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="pr-2 text-left font-medium">{r.name}</th>
                {cols.map((p) => {
                  const c = cell(r.id, p.code);
                  const v = rate(c);
                  return <td key={p.code} className="p-0"><Link href={`/app/billing/claims?status=DENIED&clinic=${r.id}&payer=${p.code}`} className="ring-focus block rounded-md px-2 py-2.5 text-center hover:brightness-95" style={{ background: `color-mix(in oklab, var(--bad) ${Math.min(80, Math.round(v * 130))}%, var(--well))` }}><span className={cn("figure block font-medium", v > 0.45 && "text-white")}>{share(v)}</span><span className={cn("figure block text-xs", v > 0.45 ? "text-white" : "text-soft")}>{c?.denials ?? 0} of {c?.claims ?? 0}</span></Link></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* Claims */
export function Claims() {
  const { typed, setTyped, calm } = useSearchText();
  const [status, setStatus] = useParam("status", "");
  const [clinic, setClinic] = useParam("clinic", "");
  const [payer, setPayer] = useParam("payer", "");
  const [denial, setDenial] = useParam("denial", "");
  const filter = [calm, status, clinic, payer, denial].join("|");
  const [at, setAt] = useState({ filter, page: 0, picked: [] as string[] });
  const now = at.filter === filter ? at : { filter, page: 0, picked: [] };
  const q = api.useClaimsQuery({ q: calm, status, clinic, payer, denial: status === "DENIED" ? denial : "", page: now.page });
  const [send, sending] = api.useSendClaimsMutation();
  const { nameOf } = useClinics();
  const can = useCan();
  const edit = can("billing", "edit") && status === "DRAFT";
  const d = q.data;
  const ready = d?.rows.filter((c) => c.status === "DRAFT" && c.hasNote) ?? [];
  const word = status ? CLAIMS[status]?.name.toLowerCase() : "";
  return (
    <Section part="Billing" title={d ? (status ? `${plural(d.total, "claim")} ${status === "DRAFT" ? "never sent" : word}, ${usdShort(d.cents)}` : `${plural(d.total, "claim")}, ${usdShort(d.cents)}`) : "Claims"} action={edit && ready.length > 0 && <Button size="lg" disabled={!now.picked.length || sending.isLoading} onClick={async () => { if (await act(send(now.picked), `${plural(now.picked.length, "claim")} sent`)) setAt({ filter, page: 0, picked: [] }); }}><Send />Send {now.picked.length || ""} to the payers</Button>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Choices label="State" value={status} onChange={setStatus} options={[{ value: "", label: "All" }, ...Object.entries(CLAIMS).map(([value, { name }]) => ({ value, label: name, count: d?.byStatus.find((s) => s.key === value)?.value })).filter((o) => o.count || o.value === status)]} />
        <SearchField label="Claim number or patient" value={typed} onChange={setTyped} className="min-w-52 flex-1 sm:max-w-xs" />
        <ClinicFilter value={clinic} onChange={setClinic} />
        <Filter label="Payer" value={payer} onChange={setPayer} options={payers} all="All payers" />
        {status === "DENIED" && <Filter label="Reason" value={denial} onChange={setDenial} options={picks(DENIALS)} all="Any reason" />}
      </div>
      <Load q={q}>
        {(x) => x.rows.length ? (
          <>
            {edit && ready.length > 0 && <label className="mb-2 flex w-fit cursor-pointer items-center gap-2.5 px-3 text-sm"><Checkbox checked={now.picked.length === ready.length} onCheckedChange={(on) => setAt({ ...now, picked: on ? ready.map((c) => c.id) : [] })} />Pick all {ready.length} that are ready on this page</label>}
            <ListTable label="Claims" rows={x.rows} href={(c) => `/app/billing/claims/${c.id}`} small={(c) => <>{c.claimNo}, {payerName(c.payer)}</>} columns={[
              { name: "Patient", cell: (c) => <Person name={c.patientName} sub={c.service} /> },
              { name: "Claim", from: "md", cell: (c) => <span className="figure">{c.claimNo}</span> },
              { name: "Visit", from: "lg", cell: (c) => <>{dayFull(c.serviceDay)}<span className="block text-xs text-soft">{nameOf(c.clinicId)}</span></> },
              { name: "Payer", from: "md", cell: (c) => payerName(c.payer) },
              { name: "Amount", from: "md", right: true, cell: (c) => <span className="figure">{usd(c.cents)}</span> },
              { name: "State", right: true, cell: (c) => <span className="inline-flex items-center gap-2">{c.denial && ["DENIED", "LOST"].includes(c.status) && <span className="text-xs text-soft max-xl:hidden">{c.denialText || DENIALS[c.denial]}</span>}<StateTag of={CLAIMS} value={c.status} />{edit && (c.hasNote ? <span className="relative z-10 -m-2 p-2"><Checkbox aria-label={`Pick ${c.claimNo}`} checked={now.picked.includes(c.id)} onCheckedChange={(on) => setAt({ ...now, picked: on ? [...now.picked, c.id] : now.picked.filter((i) => i !== c.id) })} /></span> : <span className="text-xs text-warn-ink">note missing</span>)}</span> },
            ]} />
            <Pager page={now.page} pages={x.pages} onChange={(page) => setAt({ filter, page, picked: [] })} />
          </>
        ) : <Empty title="No claim fits">Take a filter off to see more.</Empty>}
      </Load>
    </Section>
  );
}

export function ClaimPage({ id }: { id: string }) {
  const q = api.useClaimQuery(id);
  return <><BackLink href="/app/billing/claims">Claims</BackLink><Load q={q}>{(f) => <ClaimView key={`${f.claim.id}${f.claim.version}`} f={f} />}</Load></>;
}
const TELL: Record<string, (c: Claim) => string> = {
  DRAFT: (c) => (c.hasNote ? "This claim was never sent" : "This claim waits for a signed note"),
  SENT: (c) => `${payerName(c.payer)} has this claim since ${dayShort(c.sentOn)}`,
  PAID: (c) => `${payerName(c.payer)} paid ${usd(c.paidCents)}`,
  DENIED: (c) => `Refused: ${(c.denialText || DENIALS[c.denial] || "no reason given").toLowerCase()}`,
  LEAVING: () => "The appeal leaves in a few minutes",
  APPEALED: (c) => `Sent back to ${payerName(c.payer)}`,
  LOST: () => "Nobody follows this claim any more",
};
function ClaimView({ f }: { f: ClaimFile }) {
  const c = f.claim;
  const can = useCan();
  const { nameOf } = useClinics();
  const [fix, fixing] = api.useFixClaimMutation();
  const [send, sending] = api.useSendClaimsMutation();
  const [appeal, appealing] = api.useApproveAppealsMutation();
  const [giveUp, setGiveUp] = useState(false);
  const { values, text } = useForm({ authNo: c.authNo, memberNo: c.memberNo });
  const edit = can("billing", "edit");
  const open = ["DRAFT", "DENIED"].includes(c.status);
  const canAppeal = c.status === "DENIED" && c.denial === "AUTH" && !!c.authNo && c.hasNote && c.appealBy >= today();
  return (
    <>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="say max-w-[26ch] text-3xl sm:text-4xl">{(TELL[c.status] ?? (() => c.claimNo))(c)}</h1><p className="mt-2 text-sm text-soft">{c.claimNo}, {c.service.toLowerCase()} of {c.patientName} on {dayFull(c.serviceDay)}.</p></div>
        <div className="sm:text-right"><p className="numeral text-3xl">{usd(c.cents)}</p><StateTag of={CLAIMS} value={c.status} className="mt-1" /></div>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid gap-4">
          {c.status === "DENIED" && c.appealBy && <p className={cn("flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm", c.appealBy < today() ? "bg-well text-soft" : "bg-warn-soft text-warn-ink")}><AlarmClock className="size-4 shrink-0" aria-hidden />{c.appealBy < today() ? `The last day for an appeal was ${dayFull(c.appealBy)}. It can still be written off.` : `An appeal has to leave by ${dayFull(c.appealBy)}.`}</p>}
          {open && edit && (
            <Panel title={c.status === "DENIED" ? "Correct it and send it again" : "Before it leaves"}>
              <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); await fix({ id: c.id, ...values, version: c.version }); }}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Approval number" hint={c.kind === "IMAGING" ? "The payer gives it before a scan" : "Only when the payer asks for one"} error={errorOf(fixing.error, "authNo")} {...text("authNo")} />
                  <TextField label="Member number" hint="On the card of the payer" error={errorOf(fixing.error, "memberNo")} {...text("memberNo")} />
                </div>
                {otherError(fixing.error, ["authNo", "memberNo"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(fixing.error, ["authNo", "memberNo"])}</p>}
                <div className="flex flex-wrap gap-2">
                  {canAppeal && <Button size="lg" disabled={appealing.isLoading} onClick={() => act(appeal([c.id]), "Approved. It leaves in a few minutes, until then you can take it back.")}>Approve the appeal</Button>}
                  <SubmitButton busy={fixing.isLoading} variant={canAppeal || c.status === "DRAFT" ? "outline" : "default"}>{c.status === "DENIED" ? "Send the corrected claim" : "Save"}</SubmitButton>
                  {c.status === "DRAFT" && <Button size="lg" disabled={!c.hasNote || sending.isLoading} onClick={() => act(send([c.id]), "Sent")}>Send to {payerName(c.payer)}</Button>}
                  {c.status === "DENIED" && <Button size="lg" variant="ghost" onClick={() => setGiveUp(true)}>Write it off</Button>}
                </div>
              </form>
            </Panel>
          )}
          <Panel title="What happened">
            <ol>{f.events.map((e, i) => <li key={e.at + e.text} className="relative flex gap-4 pb-5 last:pb-0">{i < f.events.length - 1 && <span aria-hidden className="stitch-down absolute top-4 bottom-0 left-[5px] w-0.5 text-quiet" />}<span aria-hidden className={cn("mt-1.5 size-3 shrink-0 rounded-full border-2 border-sheet", e.tone === "bad" ? "bg-bad" : e.tone === "good" ? "bg-good" : e.tone === "warn" ? "bg-warn" : "bg-quiet")} /><span className="text-sm"><span className="block font-medium">{e.text}</span><span className="text-soft">{date(e.at)}{e.actor && `, ${e.actor}`}</span></span></li>)}</ol>
          </Panel>
        </div>
        <div className="grid gap-4">
          <Panel title="On the claim">
            <dl className="text-sm">
              {([["Patient", <Link key="p" href={`/app/patients/${c.patientId}`} className="ring-focus rounded-sm underline underline-offset-4">{c.patientName}</Link>], ["Payer", payerName(c.payer)], ["Member number", c.memberNo || "Missing"], ["Approval number", c.authNo || "None"], ["Service", `${c.serviceCode}, ${c.service}`], ["Seen by", c.staffName], ["Clinic", nameOf(c.clinicId)], ["Visit note", c.hasNote ? "Signed" : "Not signed yet"]] as [string, React.ReactNode][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b py-2 last:border-0"><dt className="text-soft">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
            </dl>
          </Panel>
          {f.similar.length > 0 && <Panel title="Claims like this one" note={`${c.service} at ${payerName(c.payer)}, the last 12 months`}><NameBars rows={f.similar.map((s) => ({ name: CLAIMS[s.key]?.name ?? s.key, value: s.value, text: count(s.value), color: s.key === "DENIED" ? "var(--bad)" : s.key === "PAID" ? "var(--c1)" : "var(--quiet)" }))} /></Panel>}
        </div>
      </div>
      {giveUp && <WriteOff c={c} onClose={() => setGiveUp(false)} />}
    </>
  );
}
function WriteOff({ c, onClose }: { c: Claim; onClose: () => void }) {
  const [off, { isLoading, error }] = api.useWriteOffMutation();
  const { values, text } = useForm({ text: "" });
  return <FormDialog open danger onClose={onClose} title={`Write off ${usd(c.cents)}?`} note="Nobody follows this claim after that, and the money is lost." submit="Write it off" busy={isLoading} error={otherError(error, ["text"])} onSubmit={async () => { if ("data" in (await off({ id: c.id, ...values }))) onClose(); }}><AreaField label="Why" autoFocus error={errorOf(error, "text")} {...text("text")} /></FormDialog>;
}

/* Appeals */
export function Appeals() {
  const [clinic, setClinic] = useParam("clinic", "");
  const [payer, setPayer] = useParam("payer", "");
  const q = api.useAppealsQuery({ clinic, payer });
  const batches = api.useBatchesQuery();
  const [left, setLeft] = useState<string[]>([]);
  const [approve, { isLoading }] = api.useApproveAppealsMutation();
  const { nameOf } = useClinics();
  const can = useCan();
  const edit = can("billing", "edit");
  const chosen = q.data?.ready.filter((c) => !left.includes(c.id)) ?? [];
  const cents = chosen.reduce((n, c) => n + c.cents, 0);
  return (
    <Section part="Billing" title={q.data ? (q.data.ready.length ? `${plural(q.data.ready.length, "refused claim")} can go back, worth ${usdShort(q.data.readyCents)}` : "No refused claim can go back right now") : "Appeals"} note="The payer refused these because the approval number was missing. The number is on file, so they can go back with it. Nothing leaves before you approve it." action={<><ClinicFilter value={clinic} onChange={setClinic} /><Filter label="Payer" value={payer} onChange={setPayer} options={payers} all="All payers" /></>}>
      <div className="grid gap-3">{batches.data?.rows.slice(0, 3).map((b) => <BatchRow key={b.id} b={b} edit={edit} />)}</div>
      <Load q={q}>
        {(d) => (
          <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1.7fr_1fr]">
            <div>
              {d.ready.length > 0 && (
                <div className="overflow-hidden rounded-xl border bg-sheet">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b px-3 py-3 sm:px-4">
                    <label className="flex cursor-pointer items-center gap-3 text-sm font-medium"><Checkbox checked={chosen.length === d.ready.length} indeterminate={chosen.length > 0 && chosen.length < d.ready.length} onCheckedChange={(on) => setLeft(on ? [] : d.ready.map((c) => c.id))} />{chosen.length} of {d.ready.length} picked</label>
                    {edit && <Button size="lg" disabled={!chosen.length || isLoading} onClick={async () => { if (await act(approve(chosen.map((c) => c.id)), "Approved. They leave in a few minutes.")) setLeft([]); }}>Approve {plural(chosen.length, "appeal")}, {usdShort(cents)}</Button>}
                  </div>
                  <ul className="max-h-[36rem] overflow-y-auto">
                    {d.ready.map((c) => { const on = !left.includes(c.id); return <li key={c.id} className={cn("flex items-center gap-3 border-b px-3 py-2 text-sm last:border-0 sm:px-4", !on && "opacity-55")}><Checkbox aria-label={`Pick ${c.claimNo}`} checked={on} onCheckedChange={() => setLeft(on ? [...left, c.id] : left.filter((x) => x !== c.id))} /><Link href={`/app/billing/claims/${c.id}`} className="ring-focus min-w-0 flex-1 rounded-sm"><span className="block truncate font-medium">{c.patientName}</span><span className="block truncate text-xs text-soft">{c.claimNo}, {c.service}, {nameOf(c.clinicId)}</span></Link><span className="text-xs text-soft max-md:hidden">with {c.authNo}</span><span className={cn("w-20 text-right text-xs max-sm:hidden", c.appealBy <= addSoon() ? "font-medium text-warn-ink" : "text-soft")}>by {dayShort(c.appealBy)}</span><span className="figure w-20 text-right">{usd(c.cents)}</span></li>; })}
                  </ul>
                </div>
              )}
              {!d.ready.length && <Empty title="Nothing to appeal">When a payer refuses a claim for a missing number, it shows up here.</Empty>}
            </div>
            <div className="grid gap-4">
              <Panel title="What to expect">
                <p className="numeral text-4xl">{share(d.chance)}</p>
                <p className="mt-1 text-sm text-soft">of earlier appeals with a number were paid. Counted over {plural(d.lookedAt, "appeal")}, so take it as likely, not as promised.</p>
                {d.ready.length > 0 && <p className="mt-3 border-t pt-3 text-sm">For the ones you picked that is about <span className="font-semibold">{usdShort(cents * d.chance)}</span>.</p>}
              </Panel>
              {d.held.length > 0 && <Panel title={`${d.held.length} have to wait`} note={`Worth ${usdShort(d.heldCents)}. Their visit notes are not signed yet.`}><ul className="-mx-2">{d.held.slice(0, 8).map((c) => <li key={c.id}><Link href={`/app/billing/claims/${c.id}`} className="ring-focus flex justify-between gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted"><span className="truncate">{c.patientName}<span className="block text-xs text-soft">waits for {c.staffName}</span></span><span className="figure">{usd(c.cents)}</span></Link></li>)}</ul></Panel>}
            </div>
          </div>
        )}
      </Load>
    </Section>
  );
}
const addSoon = () => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);

/** Approved appeals wait a few minutes. Until they leave, one click takes them back. */
function BatchRow({ b, edit }: { b: Batch; edit: boolean }) {
  const [undo, { isLoading }] = api.useUndoBatchMutation();
  const [now, setNow] = useState(() => Date.now());
  const waits = b.status === "WAITING";
  useEffect(() => {
    if (!waits) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waits]);
  const s = Math.max(0, Math.round((Date.parse(b.leavesAt) - now) / 1000));
  return (
    <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border bg-sheet p-3 text-sm sm:px-4", waits && "border-green")}>
      <StateTag of={BATCHES} value={b.status} />
      <span className="min-w-0 flex-1 basis-56"><span className="block font-medium">{b.title || plural(b.claims, "appeal")}, {usdShort(b.cents)}</span><span className="text-xs text-soft">approved by {b.approvedBy} {ago(b.createdAt, now)}</span></span>
      {waits && <><span role="timer" className="numeral text-xl">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>{edit && <Button variant="outline" size="lg" disabled={isLoading || !s} onClick={() => act(undo(b.id), "Taken back. Nothing was sent.")}><Undo2 />Take back</Button>}</>}
    </div>
  );
}

/* Deposits */
export function DepositsPage() {
  const [status, setStatus] = useParam("status", "");
  const [payer, setPayer] = useParam("payer", "");
  const q = api.useDepositsQuery({ payer, status });
  return (
    <Section part="Billing" title={q.data ? (q.data.open ? `${plural(q.data.open, "deposit doesn’t", "deposits don’t")} match the claims, ${usd(Math.abs(q.data.openCents))} apart` : "Every deposit matches its claims") : "Deposits"} note="What the payers sent to the bank in the last 90 days, next to what their claims add up to." action={<Filter label="Payer" value={payer} onChange={setPayer} options={payers} all="All payers" />}>
      <Choices label="State" className="mb-3" value={status} onChange={setStatus} options={[{ value: "", label: "All" }, ...Object.entries(DEPOSITS).map(([value, { name }]) => ({ value, label: name }))]} />
      <Load q={q}>
        {(d) => d.rows.length ? (
          <ListTable label="Deposits" rows={d.rows} href={(x) => `/app/billing/payments/${x.id}`} small={(x) => <>{dayFull(x.day)}, {usd(x.cents)}</>} columns={[
            { name: "Payer", cell: (x) => <><span className="block font-medium">{payerName(x.payer)}</span><span className="block truncate text-xs text-soft">{x.reference}</span></> },
            { name: "Day", from: "md", cell: (x) => dayFull(x.day) },
            { name: "Claims", from: "lg", right: true, cell: (x) => <span className="figure">{x.claims}</span> },
            { name: "At the bank", from: "md", right: true, cell: (x) => <span className="figure">{usd(x.cents)}</span> },
            { name: "Claims add up to", from: "md", right: true, cell: (x) => <span className="figure text-soft">{usd(x.expected)}</span> },
            { name: "State", right: true, cell: (x) => <span className="inline-flex flex-wrap items-center justify-end gap-2">{x.status === "OFF" && <span className="figure text-bad-ink">{x.cents < x.expected ? "−" : "+"}{usd(Math.abs(x.cents - x.expected))}</span>}<StateTag of={DEPOSITS} value={x.status} /></span> },
          ]} />
        ) : <Empty title="No deposit fits" />}
      </Load>
    </Section>
  );
}
export function DepositPage({ id }: { id: string }) {
  const q = api.useDepositQuery(id);
  return <><BackLink href="/app/billing/payments">Deposits</BackLink><Load q={q}>{(f) => <DepositView f={f} />}</Load></>;
}
function DepositView({ f }: { f: DepositFile }) {
  const d = f.deposit;
  const off = d.cents - d.expected;
  const can = useCan();
  const [settle, { isLoading, error }] = api.useSettleDepositMutation();
  const { values, text } = useForm({ text: "" });
  // A claim that alone explains the difference is the first place to look.
  const match = d.status === "OFF" ? f.claims.filter((c) => c.paidCents === Math.abs(off)) : [];
  return (
    <>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4"><div><h1 className="say max-w-[24ch] text-3xl sm:text-4xl">{off ? `${payerName(d.payer)} sent ${usd(Math.abs(off))} ${off < 0 ? "too little" : "too much"}` : "This deposit matches"}</h1><p className="mt-2 text-sm text-soft">{d.reference}, {dayFull(d.day)}, for {plural(d.claims, "claim")}.</p></div><StateTag of={DEPOSITS} value={d.status} /></header>
      <Figures className="grid-cols-1 sm:grid-cols-3 xl:grid-cols-3"><Figure label="At the bank" value={usd(d.cents)} /><Figure label="Claims add up to" value={usd(d.expected)} /><Figure label="Difference" value={<span className={off ? "text-bad-ink" : undefined}>{off < 0 ? "−" : ""}{usd(Math.abs(off))}</span>} /></Figures>
      <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
        <ListTable label="Claims in this deposit" rows={f.claims} href={(c) => `/app/billing/claims/${c.id}`} small={(c) => c.claimNo} columns={[{ name: "Patient", cell: (c) => <><span className="block truncate font-medium">{c.patientName}</span><span className="block truncate text-xs text-soft">{c.service}</span></> }, { name: "Claim", from: "md", cell: (c) => <span className="figure">{c.claimNo}</span> }, { name: "Visit", from: "md", cell: (c) => dayShort(c.serviceDay) }, { name: "Paid", right: true, cell: (c) => <span className="figure">{usd(c.paidCents)}</span> }]} />
        <div className="grid gap-4">
          {match.length > 0 && <Panel title="A first place to look"><p className="text-sm text-soft">{plural(match.length, "claim")} in this deposit {match.length === 1 ? "is" : "are"} worth exactly the difference: {match.slice(0, 3).map((c) => c.claimNo).join(", ")}.</p></Panel>}
          {d.status === "OFF" && can("billing", "edit") && <Panel title="Explain the difference" note="Ask the payer first. Your words stay with the deposit."><form className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); await settle({ id: d.id, ...values }); }}><AreaField label="What it is" placeholder="The payer took back an old overpayment" error={errorOf(error, "text")} {...text("text")} />{otherError(error, ["text"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(error, ["text"])}</p>}<SubmitButton busy={isLoading} className="justify-self-start">Close the difference</SubmitButton></form></Panel>}
          {d.note && <Panel title="Explanation"><p className="text-sm">{d.note}</p></Panel>}
        </div>
      </div>
    </>
  );
}

/* Invoices */
export function InvoicesPage() {
  const { typed, setTyped, calm } = useSearchText();
  const [status, setStatus] = useParam("status", "");
  const [clinic, setClinic] = useParam("clinic", "");
  const filter = [calm, status, clinic].join("|");
  const [at, setAt] = useState({ filter, page: 0 });
  const page = at.filter === filter ? at.page : 0;
  const q = api.useInvoicesQuery({ q: calm, status, clinic, page });
  const [open, setOpen] = useState<Invoice | null>(null);
  const can = useCan();
  const { nameOf } = useClinics();
  const edit = can("billing", "edit");
  return (
    <Section part="Billing" title={q.data ? `Patients owe ${usdShort(q.data.openCents)}${q.data.lateCents ? `, ${usdShort(q.data.lateCents)} of it is late` : ""}` : "Invoices"} note="The part of a visit that the payer leaves to the patient.">
      <div className="mb-3 flex flex-wrap items-center gap-2"><Choices label="State" value={status} onChange={setStatus} options={[{ value: "", label: "All" }, { value: "OPEN", label: "Open" }, { value: "OVERDUE", label: "Overdue" }, { value: "PAID", label: "Paid" }]} /><SearchField label="Invoice or patient" value={typed} onChange={setTyped} className="min-w-52 flex-1 sm:max-w-xs" /><ClinicFilter value={clinic} onChange={setClinic} /></div>
      <Load q={q}>
        {(d) => d.rows.length ? <>
          <ListTable label="Invoices" rows={d.rows} small={(i) => <>{i.invoiceNo}, due {dayShort(i.dueOn)}</>} columns={[
            { name: "Patient", cell: (i) => <Link href={`/app/patients/${i.patientId}`} className="ring-focus block rounded-md"><Person name={i.patientName} sub={i.about} /></Link> },
            { name: "Invoice", from: "md", cell: (i) => <span className="figure">{i.invoiceNo}</span> },
            { name: "Clinic", from: "xl", cell: (i) => nameOf(i.clinicId) },
            { name: "Due", from: "md", cell: (i) => dayFull(i.dueOn) },
            { name: "Amount", from: "md", right: true, cell: (i) => <span className="figure">{usd(i.cents)}{i.paidCents > 0 && i.paidCents < i.cents && <span className="block text-xs text-soft">{usd(i.paidCents)} paid</span>}</span> },
            { name: "State", from: "lg", right: true, cell: (i) => <StateTag of={INVOICES} value={i.status} /> },
            { name: "Payment", right: true, cell: (i) => edit ? <Button variant={i.paidCents < i.cents ? "outline" : "ghost"} onClick={() => setOpen(i)}>{i.paidCents < i.cents ? "Take a payment" : "Give back"}</Button> : <span className="figure md:hidden">{usd(i.cents)}</span> },
          ]} />
          <Pager page={page} pages={d.pages} onChange={(p) => setAt({ filter, page: p })} />
        </> : <Empty title="No invoice fits" />}
      </Load>
      {open && <PayDialog i={open} onClose={() => setOpen(null)} />}
    </Section>
  );
}
function PayDialog({ i, onClose }: { i: Invoice; onClose: () => void }) {
  const back = i.paidCents >= i.cents;
  const [pay, { isLoading, error }] = api.usePayMutation();
  const { values, set, text } = useForm({ amount: moneyText(back ? i.paidCents : i.cents - i.paidCents), method: "CARD", note: "" });
  const cents = centsOf(values.amount);
  return (
    <FormDialog open danger={back} onClose={onClose} title={back ? "Give money back" : "Take a payment"} note={`${i.patientName}, ${i.invoiceNo}. ${i.about}.`} submit={back ? `Give back ${cents ? usd(cents) : ""}` : `Take ${cents ? usd(cents) : ""}`} busy={isLoading} error={otherError(error, ["cents", "method", "note"])} onSubmit={async () => { if ("data" in (await pay({ id: i.id, cents: cents ?? 0, method: values.method, note: values.note, back }))) onClose(); }}>
      <TextField label="Amount" before="$" inputMode="decimal" autoFocus error={errorOf(error, "cents")} {...text("amount")} />
      <PickField label={back ? "How it goes back" : "Paid by"} value={values.method} onChange={(v) => set("method", v)} options={picks(METHODS)} error={errorOf(error, "method")} />
      <TextField label={back ? "Why" : "Note"} hint={back ? undefined : "Only if there is something to say"} error={errorOf(error, "note")} {...text("note")} />
    </FormDialog>
  );
}

/* Revenue */
export function RevenuePage() {
  const [clinic, setClinic] = useParam("clinic", "");
  const q = api.useRevenueQuery({ month: "", clinic });
  return (
    <Section part="Billing" title={q.data ? headline(q.data.months) : "Revenue"} note="By the month of the visit. The newest months still grow, because payers need two to four weeks." action={<ClinicFilter value={clinic} onChange={setClinic} />}>
      <Load q={q}>
        {(d) => d.months.length ? (
          <div className="grid gap-4 xl:grid-cols-2">
            <ChartPanel className="xl:col-span-2" title="Collected by payer" numbers={{ head: ["Month", ...d.payers.map((p) => p.name)], rows: [...new Set(d.months.map((m) => m.month))].map((m) => [monthName(m), ...d.payers.map((p) => usd(d.months.find((x) => x.month === m && x.payer === p.code)?.paid ?? 0))]) }}><RevenueBands rows={d.months} className="h-72" /></ChartPanel>
            <Panel title="How long payers take" note="Open claims by age, and the average days until the money comes."><AgingBars rows={d.aging} /></Panel>
            <Panel title="How fast a month is paid" note="Share of the month’s money that had come in so many weeks after the visit."><CohortTable cells={d.cohort} /></Panel>
          </div>
        ) : <Empty title="No money yet">The first claims show up here once they are sent.</Empty>}
      </Load>
    </Section>
  );
}
function headline(rows: { month: string; paid: number }[]) {
  const by = (m: string) => rows.filter((r) => r.month === m).reduce((n, r) => n + r.paid, 0);
  const last = lastMonth();
  const year = rows.reduce((n, r) => n + r.paid, 0);
  return `${usdShort(year)} in twelve months, ${usdShort(by(last))} for ${monthName(last).split(" ")[0]}`;
}
