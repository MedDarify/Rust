"use client";

import { Banknote, CalendarClock, CircleX, Send, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Change, Choices, Empty, Figure, Figures, Load, PageHead, Pager, Panel, SearchField, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { act } from "@/lib/act";
import { count, percent, plural, usd, usdShort } from "@/lib/format";
import { useCalm, useCan, useNow, useParam } from "@/lib/hooks";
import { CLAIMS } from "@/lib/names";
import { day } from "@/lib/time";
import type { Claim, ClaimShow, ClaimSummary } from "@/lib/types";
import { api } from "@/store/api";

const AGE_COLORS = ["var(--glow-a)", "var(--glow-b)", "var(--warn)", "var(--bad)"];

export function BillingPage() {
  const [show, setShow] = useParam<ClaimShow>("show", "action", ["action", "draft", "open", "denied", "paid", "all"]);
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim());
  const filter = `${show}|${calm}`;
  const [at, setAt] = useState({ filter, page: 0 });
  const page = at.filter === filter ? at.page : 0;
  const list = api.useClaimsQuery({ show, q: calm, page });
  const summary = api.useClaimSummaryQuery();
  const s = summary.data;
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [submit, { isLoading }] = api.useSubmitClaimsMutation();
  const edit = useCan()("claims", "edit");
  const drafts = (list.data?.claims ?? []).filter((c) => c.status === "DRAFT");
  const chosen = drafts.filter((c) => picked.has(c.id));
  const tab = (value: ClaimShow, label: string) => ({ value, label, count: s?.counts[value] });
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; });
  return (
    <>
      <PageHead title="Billing" note="What payers owe, what they refused, and what nobody has sent yet." />
      {s && (
        <>
          <Figures className="mb-4 lg:mb-5">
            <Figure label="Collected, 30 days" icon={Banknote} value={usdShort(s.collected.cents)}><Change value={s.collected.change} /></Figure>
            <Figure label="Not paid yet" icon={ShieldCheck} value={usdShort(s.open.cents)}>{count(s.open.count)} claims</Figure>
            <Figure label="Denied" icon={CircleX} value={`${s.denialRate}%`}>of decided claims</Figure>
            <Figure label="Time to payment" icon={CalendarClock} value={s.daysToPay === null ? "No data" : plural(s.daysToPay, "day")}>usual</Figure>
          </Figures>
          <Aging s={s} />
        </>
      )}
      <div className="mt-5 mb-4 flex flex-wrap items-center justify-between gap-3">
        <Choices label="Which claims" value={show} onChange={(v) => { setShow(v); setPicked(new Set()); }} options={[tab("action", "To do"), tab("draft", "Drafts"), tab("open", "Submitted"), tab("denied", "Denied"), tab("paid", "Paid"), tab("all", "All")]} />
        <SearchField label="Patient or claim number" value={q} onChange={setQ} className="w-full sm:w-72" />
      </div>
      <Load q={list}>
        {(d) => d.claims.length ? (
          <>
            <div className="lift rounded-xl bg-sheet p-2 sm:rounded-2xl sm:p-4">
              {edit && drafts.length > 0 && (
                <div className="mb-2 flex min-h-10 flex-wrap items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm">
                  <label className="flex items-center gap-2.5"><Checkbox checked={chosen.length === drafts.length} indeterminate={chosen.length > 0 && chosen.length < drafts.length} onCheckedChange={() => setPicked(chosen.length === drafts.length ? new Set() : new Set(drafts.map((c) => c.id)))} />{chosen.length ? `${plural(chosen.length, "draft")} picked, ${usd(chosen.reduce((n, c) => n + c.amountCents, 0))}` : `Pick all ${drafts.length} drafts on this page`}</label>
                  {chosen.length > 0 && <Button disabled={isLoading} onClick={async () => { if (await act(submit(chosen.map((c) => c.id)), `Submitted ${plural(chosen.length, "claim")}`)) setPicked(new Set()); }}><Send />Submit</Button>}
                </div>
              )}
              <ul>{d.claims.map((c) => <ClaimRow key={c.id} c={c} picked={edit && c.status === "DRAFT" ? picked.has(c.id) : null} space={edit && drafts.length > 0} onPick={() => toggle(c.id)} />)}</ul>
            </div>
            <Pager page={d.page} pages={d.pages} onChange={(n) => { setAt({ filter, page: n }); setPicked(new Set()); }} />
          </>
        ) : <Empty title={calm ? `Nothing matches “${calm}”` : show === "action" ? "Nothing to do" : "No claims here"} className="bg-sheet">{calm ? "Try the patient’s name or the number after CLM." : "Finished visits turn into draft claims on their own."}</Empty>}
      </Load>
    </>
  );
}

function ClaimRow({ c, picked, space, onPick }: { c: Claim; picked: boolean | null; space: boolean; onPick: () => void }) {
  const now = useNow();
  const left = c.status === "DENIED" && c.appealBy && now ? Math.ceil((Date.parse(c.appealBy) - now) / 86_400_000) : null;
  return (
    <li className="relative flex items-center gap-3 border-b px-2 py-3 text-sm last:border-0 hover:bg-muted sm:px-3">
      {space && <span className="relative z-10 grid w-5 shrink-0 place-items-center">{picked !== null && <Checkbox aria-label={`Pick ${c.number}`} checked={picked} onCheckedChange={onPick} />}</span>}
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,1.6fr)_6rem_6.5rem]">
        <span className="min-w-0"><Link href={`/app/billing/${c.id}`} className="block truncate rounded-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{c.patient}</Link><span className="block truncate text-xs text-soft">{c.number}, {day(c.serviceAt)}</span></span>
        <span className="hidden min-w-0 md:block"><span className="block truncate">{c.service}</span><span className="block truncate text-xs text-soft">{c.payer}</span></span>
        <span className="hidden min-w-0 text-soft md:block">{c.status === "DENIED" ? <><span className="block truncate text-ink">{c.denialReason}</span>{left !== null && <span className={cn("block text-xs", left <= 7 && left > 0 && "font-medium text-bad-ink")}>{left > 0 ? `${plural(left, "day")} left to appeal` : "Too late to appeal"}</span>}</> : c.submittedAt ? `Sent ${day(c.submittedAt)}` : "Not sent yet"}</span>
        <span className="figure text-right font-semibold">{usd(c.amountCents)}</span>
        <span className="justify-self-end max-md:col-start-2"><Tag tone={CLAIMS[c.status].tone}>{CLAIMS[c.status].name}</Tag></span>
      </div>
    </li>
  );
}

function Aging({ s }: { s: ClaimSummary }) {
  const total = s.aging.reduce((n, a) => n + a.cents, 0);
  if (!total) return null;
  return (
    <Panel title="How long money has been open" note="Unpaid claims by the days since the visit">
      <div aria-hidden className="flex h-4 gap-0.5 overflow-hidden rounded-full">{s.aging.map((a, i) => a.cents > 0 && <span key={a.label} style={{ width: `${(a.cents / total) * 100}%`, background: AGE_COLORS[i] }} />)}</div>
      <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">{s.aging.map((a, i) => <div key={a.label}><dt className="flex items-center gap-2 text-xs text-soft"><span aria-hidden className="size-2.5 rounded-[4px]" style={{ background: AGE_COLORS[i] }} />{a.label}</dt><dd className="mt-1"><span className="numeral text-lg">{usdShort(a.cents)}</span> <span className="text-xs text-soft">{plural(a.count, "claim")}, {Math.round(percent(a.cents, total))}%</span></dd></div>)}</dl>
    </Panel>
  );
}
