"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { BackLink } from "@/components/shared/back-link";
import { AgentMark, Load, Panel, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { AGENTS, SUGGESTIONS } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { ago, clock, day } from "@/lib/time";
import type { SuggestionBody, SuggestionPage } from "@/lib/types";
import { api } from "@/store/api";

export function SuggestionView({ id }: { id: string }) {
  const q = api.useSuggestionQuery(id, { pollingInterval: 60_000 });
  return <><BackLink href="/app/agents">Agents</BackLink><Load q={q}>{(s) => <Detail key={s.id} s={s} />}</Load></>;
}

const TONE = { good: "var(--glow-b)", warn: "var(--warn)", plain: "var(--quiet)" };

function Detail({ s }: { s: SuggestionPage }) {
  const [approve, { isLoading, error }] = api.useApproveMutation();
  const [draft, setDraft] = useState(s.body.draft ?? "");
  const [refusing, setRefusing] = useState(false);
  const { facts, steps, options, reasons } = s.body;
  const waiting = s.status === "WAITING";
  const yes = async () => {
    const r = await approve({ id: s.id, ...(s.body.draft !== undefined && { text: draft }) });
    if ("data" in r) toast.success("Approved and done");
    else toast.error(messageOf(r.error));
  };
  return (
    <>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <AgentMark kind={s.agent} className="size-13" />
          <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-sm text-soft">{AGENTS[s.agent].name} agent, {ago(s.createdAt)}<Tag tone={SUGGESTIONS[s.status].tone}>{waiting && !s.mine ? "Waiting" : SUGGESTIONS[s.status].name}</Tag></p><h1 className="wide mt-1 text-2xl leading-8 font-semibold">{s.title}</h1><p className="mt-1 max-w-[70ch] text-sm text-soft">{s.summary}</p></div>
        </div>
        {waiting && s.mine && <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1"><Button size="lg" variant="outline" onClick={() => setRefusing(true)}><X />Dismiss</Button><Button size="lg" disabled={isLoading} onClick={yes}><Check />Approve</Button></div>}
      </header>
      {!waiting && s.decidedAt && <p className="mb-4 rounded-xl bg-sheet px-4 py-3 text-sm lift">{s.status === "EXPIRED" ? `It went out of date on ${day(s.decidedAt)}, because things changed before anyone decided.` : <>{s.decidedBy} {s.status === "APPROVED" ? "approved" : "dismissed"} it on {day(s.decidedAt)}, {clock(s.decidedAt)}.{s.reason && ` “${s.reason}”`}</>}</p>}
      {waiting && !s.mine && <p className="mb-4 rounded-xl bg-sheet px-4 py-3 text-sm lift">Your role can read this one. Someone who may do the same by hand decides.</p>}
      {facts.length > 0 && <dl className="mb-4 grid grid-cols-2 gap-2.5 sm:gap-4 lg:mb-5 lg:grid-cols-4">{facts.map((f) => <div key={f.label} className="lift rounded-2xl bg-sheet p-4"><dt className="text-xs text-soft">{f.label}</dt><dd className={cn("mt-1 font-semibold", f.tone === "warn" && "text-warn-ink", f.tone === "good" && "text-good")}>{f.value}</dd></div>)}</dl>}
      <div className="grid items-start gap-4 lg:grid-cols-5 lg:gap-5">
        <div className="grid gap-4 lg:col-span-3 lg:gap-5">
          {reasons.length > 0 && <Panel title="Why"><ol className="grid gap-7">{reasons.map((r) => <Reason key={r.title} r={r} />)}</ol></Panel>}
          {s.body.draft !== undefined && <Panel title="The text">{waiting && s.mine ? <AreaField label="Read it before you approve. You can change it." rows={8} value={draft} onChange={(e) => setDraft(e.target.value)} error={errorOf(error, "text")} /> : <p className="max-w-[70ch] text-sm leading-relaxed whitespace-pre-line">{s.body.draft}</p>}</Panel>}
        </div>
        <div className="grid gap-4 lg:col-span-2 lg:gap-5">
          {steps.length > 0 && <Panel title={s.status === "APPROVED" ? "What happened" : "If you approve"}><ol className="grid gap-4">{steps.map((x, i) => <li key={x.title} className="flex gap-3 text-sm"><span aria-hidden className="figure grid size-7 shrink-0 place-items-center rounded-full bg-bar text-xs font-semibold text-white">{i + 1}</span><span><span className="block pt-0.5 font-medium">{x.title}</span><span className="text-soft">{x.text}</span></span></li>)}</ol></Panel>}
          {options.length > 0 && <Panel title="Also looked at"><ul className="grid gap-3 text-sm">{options.map((o) => <li key={o.title} className="rounded-xl bg-muted p-3.5"><p className="font-medium">{o.title}</p><p className="text-soft">{o.text}</p></li>)}</ul></Panel>}
          <Panel title="How it did before">{s.past.all ? <><p className="text-sm">People approved <b className="font-semibold">{s.past.approved} of {plural(s.past.all, "suggestion")}</b> from this agent.</p><div aria-hidden className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-well"><span className="bg-brand" style={{ width: `${(s.past.approved / s.past.all) * 100}%` }} /></div></> : <p className="text-sm text-soft">Nobody has decided on this agent yet.</p>}</Panel>
        </div>
      </div>
      {refusing && <DismissDialog id={s.id} onClose={() => setRefusing(false)} />}
    </>
  );
}

function Reason({ r }: { r: SuggestionBody["reasons"][number] }) {
  const most = Math.max(1, ...(r.bars ?? []).map((b) => b.value));
  return (
    <li>
      <div className="flex items-start justify-between gap-3"><h3 className="text-sm font-semibold">{r.title}</h3><Tag>{r.source}</Tag></div>
      <p className="mt-1 max-w-[62ch] text-sm text-soft">{r.text}</p>
      {r.bars && <ul className="mt-3.5 grid gap-2">{r.bars.map((b) => <li key={b.label} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-3 text-xs"><span className="truncate text-soft">{b.label}</span><span aria-hidden className="h-5 rounded-md bg-well"><span className="block h-full rounded-md" style={{ width: `${Math.max(2, (b.value / most) * 100)}%`, background: TONE[b.tone ?? "plain"] }} /></span><span className="figure min-w-10 text-right font-medium">{b.text ?? b.value}</span></li>)}</ul>}
    </li>
  );
}

const WHY = ["We already solved this another way", "Not the right moment", "The numbers are wrong"];
function DismissDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [dismiss, { isLoading, error }] = api.useDismissMutation();
  const [reason, setReason] = useState("");
  return (
    <FormDialog open onClose={onClose} title="Dismiss this suggestion" note="The agent does not suggest the same thing again." submit="Dismiss" busy={isLoading} error={otherError(error, ["reason"])} onSubmit={async () => { if ("data" in (await dismiss({ id, reason }))) { toast.success("Dismissed"); onClose(); } }}>
      <div className="flex flex-wrap gap-2">{WHY.map((w) => <Button key={w} type="button" variant={reason === w ? "default" : "secondary"} aria-pressed={reason === w} onClick={() => setReason(w)}>{w}</Button>)}</div>
      <TextField label="Why not?" value={reason} onChange={(e) => setReason(e.target.value)} error={errorOf(error, "reason")} />
    </FormDialog>
  );
}
