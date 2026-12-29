"use client";

import { Check, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { AreaField, FormDialog } from "@/components/shared/form";
import { Choices, StateTag, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, mad, whole } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { pageOf, PROPOSAL } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { when } from "@/lib/time";
import type { Impact, Proposal } from "@/lib/types";
import { api } from "@/store/api";
import { agentName, ByAgent } from "./parts";

/** Yes or no to an agent, with a word about how it went. */
export function useDecide() {
  const [decide, { isLoading }] = api.useDecideMutation();
  return {
    busy: isLoading,
    approve: (p: Proposal, text?: string) => act(decide({ id: p.id, yes: true, ...(text && { text }) }), `Approved: ${p.title}`),
    dismiss: (p: Proposal, reason: string) => act(decide({ id: p.id, yes: false, reason }), "Dismissed. Your reason is in the log."),
  };
}

/** What changes: now and then, side by side. */
export function ImpactTable({ impact, next = "Then" }: { impact: Impact[]; next?: string }) {
  if (!impact.length) return null;
  const before = impact.some((i) => i.now);
  return (
    <table className="w-full text-[0.8125rem]">
      <caption className="sr-only">What changes</caption>
      <thead className="text-xs text-soft"><tr><th scope="col" className="sr-only">What</th>{before && <th scope="col" className="pb-1.5 text-right font-normal">Now</th>}<th scope="col" className={cn("pb-1.5 text-right font-normal", !before && "sr-only")}>{next}</th></tr></thead>
      <tbody>
        {impact.map((i) => (
          <tr key={i.label} className="border-t border-line/70">
            <th scope="row" className="py-2 pr-3 text-left font-normal text-soft">{i.label}</th>
            {before && <td className="figure py-2 pl-2 text-right text-soft">{i.now}</td>}
            <td className={cn("figure py-2 pl-3 text-right font-medium", i.better ? "text-good" : "text-ink")}>{i.next}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One question of an agent, with its answer buttons. */
export function ProposalCard({ proposal: p, compact, className }: { proposal: Proposal; compact?: boolean; className?: string }) {
  const can = useCan();
  const { approve, busy } = useDecide();
  const [open, setOpen] = useState<"" | "look" | "no">("");
  const waits = p.state === "WAITING";
  return (
    <article className={cn("rounded-xl bg-sheet p-3.5", className)}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm leading-snug font-medium">{whole(p.title)}</h3>
        {p.urgent && waits ? <Tag tone="bad">Urgent</Tag> : !waits && <StateTag of={PROPOSAL} value={p.state} />}
      </div>
      <p className={cn("mt-1 text-[0.8125rem] text-soft", compact && "line-clamp-2")}>{whole(p.why)}</p>
      {(p.effect || p.score > 0) && (
        <p className="mt-2.5 flex flex-wrap gap-1.5">
          {p.effect && <Tag tone="lime" className="h-auto py-1 whitespace-normal">{p.effect}</Tag>}
          {p.score > 0 && <Tag>Fits {p.score} of 100</Tag>}
        </p>
      )}
      {waits ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {can("decide") && <Button variant="dark" size="sm" disabled={busy} onClick={() => (p.text ? setOpen("look") : approve(p))}><Check />{p.text ? "Read and send" : "Approve"}</Button>}
          <Button variant="outline" size="sm" onClick={() => setOpen("look")}>Details</Button>
          {can("decide") && <Button variant="ghost" size="sm" className="text-soft" onClick={() => setOpen("no")}>Dismiss</Button>}
        </div>
      ) : (
        <p className="mt-2.5 text-xs text-soft">{p.decidedAt && `${p.state === "AUTO" ? "Done alone" : p.decidedBy ? `By ${p.decidedBy}` : "Closed"}, ${when(p.decidedAt)}`}{p.reason && `. ${p.reason}`}</p>
      )}
      {open === "look" && <LookDialog proposal={p} onClose={() => setOpen("")} onDismiss={() => setOpen("no")} />}
      {open === "no" && <DismissDialog proposal={p} onClose={() => setOpen("")} />}
    </article>
  );
}

function LookDialog({ proposal: p, onClose, onDismiss }: { proposal: Proposal; onClose: () => void; onDismiss: () => void }) {
  const can = useCan();
  const [decide, { isLoading, error }] = api.useDecideMutation();
  const [text, setText] = useState(p.text);
  const may = can("decide") && p.state === "WAITING";
  return (
    <FormDialog
      open
      onClose={onClose}
      title={p.title}
      note={p.why}
      submit={may ? (p.text ? "Send message" : "Approve") : "Close"}
      last={!may}
      busy={isLoading}
      error={error && messageOf(error)}
      onSubmit={async () => {
        if (!may) return onClose();
        if (await act(decide({ id: p.id, yes: true, ...(p.text && { text }) }), `Approved: ${p.title}`)) onClose();
      }}
    >
      <ByAgent agent={p.agent} />
      <ImpactTable impact={p.impact} />
      {p.text && <AreaField label="Message" value={text} onChange={(e) => setText(e.target.value)} read readOnly={!may} rows={7} hint={may ? "The agent wrote this from live data. You can change every word." : undefined} />}
      <dl className="grid gap-2 text-[0.8125rem]">
        {p.effect && <Line label="Result">{p.effect}</Line>}
        {p.shipment && <Line label="Shipment"><Link className="underline underline-offset-4" href={pageOf("shipment", p.shipment)}>{p.shipment}</Link></Line>}
        {p.driverId && <Line label="Driver"><Link className="underline underline-offset-4" href={pageOf("driver", p.driverId)}>{p.driverId}</Link></Line>}
        {p.vehicle && <Line label="Truck"><Link className="underline underline-offset-4" href={pageOf("vehicle", p.vehicle)}>{p.vehicle}</Link></Line>}
        {p.money > 0 && <Line label="Costs">{mad(p.money)}</Line>}
        {p.minutes > 0 && <Line label="Saves you">about {count(p.minutes)} min of work</Line>}
        {p.expiresAt && p.state === "WAITING" && <Line label="Useful until">{when(p.expiresAt)}</Line>}
      </dl>
      {p.held && p.state === "WAITING" && <p className="flex gap-2 rounded-xl bg-panel p-3 text-xs text-soft"><Lock className="mt-px size-3.5 shrink-0" aria-hidden />{p.held}</p>}
      {may && <button type="button" className="ring-focus w-fit rounded-sm text-[0.8125rem] text-soft underline underline-offset-4 hover:text-ink" onClick={onDismiss}>Dismiss this instead</button>}
    </FormDialog>
  );
}
const Line = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex justify-between gap-4"><dt className="text-soft">{label}</dt><dd className="text-right font-medium">{children}</dd></div>;

const WHY_NOT = ["Not the right moment", "I know something the agent does not", "I do it myself"];
function DismissDialog({ proposal: p, onClose }: { proposal: Proposal; onClose: () => void }) {
  const { dismiss, busy } = useDecide();
  const [reason, setReason] = useState(WHY_NOT[0]);
  const [own, setOwn] = useState("");
  return (
    <FormDialog open onClose={onClose} title="Dismiss this?" note={p.title} submit="Dismiss" busy={busy} onSubmit={async () => { if (await dismiss(p, own.trim() || reason)) onClose(); }}>
      <Choices label="Why" value={reason} onChange={setReason} options={WHY_NOT.map((w) => ({ value: w, label: w }))} className="max-w-full flex-wrap rounded-2xl" />
      <AreaField label="Or in your own words" value={own} onChange={(e) => setOwn(e.target.value)} maxLength={300} hint={`${agentName(p.agent)} shows this reason in the log.`} />
    </FormDialog>
  );
}
