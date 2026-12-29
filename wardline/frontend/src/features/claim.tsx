"use client";

import { Banknote, CircleX, FileCheck2, Send } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { BackLink } from "@/components/shared/back-link";
import { Load, PageHead, Panel, Row, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { LogList } from "@/components/shared/log-list";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { usd } from "@/lib/format";
import { useCan, useNow } from "@/lib/hooks";
import { CLAIMS } from "@/lib/names";
import { date, day } from "@/lib/time";
import type { ClaimPage } from "@/lib/types";
import { api } from "@/store/api";

export function ClaimView({ id }: { id: string }) {
  const q = api.useClaimQuery(id);
  return <><BackLink href="/app/billing">Billing</BackLink><Load q={q}>{(d) => <Page d={d} />}</Load></>;
}

function Page({ d }: { d: ClaimPage }) {
  const { claim: c } = d;
  const edit = useCan()("claims", "edit");
  const now = useNow();
  const [submit, submitting] = api.useSubmitClaimsMutation();
  const [open, setOpen] = useState<"deny" | "appeal" | "pay" | null>(null);
  const left = c.amountCents - c.paidCents;
  const canAppeal = c.status === "DENIED" && c.appealBy && now && Date.parse(c.appealBy) > now;
  const close = () => setOpen(null);
  return (
    <>
      <PageHead title={<span className="flex flex-wrap items-center gap-3">{c.number}<Tag tone={CLAIMS[c.status].tone}>{CLAIMS[c.status].name}</Tag></span>} note={`${c.service} for ${c.patient}, ${day(c.serviceAt)}`}>
        {edit && c.status === "DRAFT" && <Button size="lg" disabled={submitting.isLoading} onClick={() => act(submit([c.id]), `Submitted ${c.number}`)}><Send />Submit the claim</Button>}
        {edit && (c.status === "SUBMITTED" || c.status === "APPEALED") && <>{c.payer !== "Self-pay" && <Button size="lg" variant="outline" onClick={() => setOpen("deny")}><CircleX />Payer said no</Button>}<Button size="lg" onClick={() => setOpen("pay")}><Banknote />Record a payment</Button></>}
        {edit && canAppeal && <Button size="lg" onClick={() => setOpen("appeal")}><FileCheck2 />Appeal</Button>}
      </PageHead>
      {c.status === "DENIED" && (
        <div className="mb-4 rounded-xl bg-bad-soft px-4 py-3.5 text-sm text-bad-ink lg:mb-5"><p className="font-semibold">{c.payer} denied it: {c.denialReason?.toLowerCase()}</p><p className="mt-0.5">{c.appealBy && now ? (Date.parse(c.appealBy) > now ? `You can appeal until ${date(c.appealBy)}.` : `The time to appeal ended on ${date(c.appealBy)}.`) : ""}</p></div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-3 lg:gap-5">
        <Panel title="The claim">
          <p className="numeral text-3xl">{usd(c.amountCents)}</p>
          <p className="mt-1 mb-3 text-sm text-soft">{left === 0 ? "Paid in full" : c.paidCents ? `${usd(c.paidCents)} paid, ${usd(left)} open` : "Nothing paid yet"}</p>
          <dl>
            <Row label="Patient"><Link href={`/app/patients/${c.patientId}`} className="ring-focus rounded-sm underline decoration-quiet underline-offset-4 hover:decoration-ink">{c.patient}</Link></Row>
            <Row label="MRN">{c.mrn}</Row><Row label="Payer">{c.payer}</Row><Row label="Service">{c.service}</Row><Row label="Code">{c.code}</Row>
            {c.doctor && <Row label="Doctor">{c.doctor}</Row>}{c.department && <Row label="Department">{c.department}</Row>}
            {c.submittedAt && <Row label="Submitted">{date(c.submittedAt)}</Row>}{c.decidedAt && <Row label="Answered">{date(c.decidedAt)}</Row>}
          </dl>
        </Panel>
        <div className="grid gap-4 lg:col-span-2 lg:gap-5">
          {c.appealText && <Panel title="Appeal"><p className="max-w-[70ch] text-sm leading-relaxed whitespace-pre-line">{c.appealText}</p></Panel>}
          <Panel title="Payments">{d.payments.length ? <ul>{d.payments.map((p) => <li key={p.id} className="flex justify-between gap-4 border-b py-2.5 text-sm first:pt-0 last:border-0 last:pb-0"><span>{p.method}<span className="block text-xs text-soft">{date(p.paidAt)}</span></span><span className="figure font-semibold">{usd(p.amountCents)}</span></li>)}</ul> : <p className="text-sm text-soft">No payment yet.</p>}</Panel>
          <Panel title="What people did"><LogList lines={d.log} empty="Nobody has touched this claim by hand." /></Panel>
        </div>
      </div>
      {open === "deny" && <DenyDialog id={c.id} onClose={close} />}
      {open === "appeal" && <AppealDialog id={c.id} draft={d.draft ?? ""} onClose={close} />}
      {open === "pay" && <PayDialog id={c.id} left={left} onClose={close} />}
    </>
  );
}

function DenyDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: lists } = api.useListsQuery();
  const [deny, { isLoading, error }] = api.useDenyClaimMutation();
  const [reason, setReason] = useState("");
  return (
    <FormDialog open onClose={onClose} title="The payer said no" note="You then have 30 days to appeal." submit="Record the denial" busy={isLoading} error={otherError(error, ["reason"])} onSubmit={async () => { if ("data" in (await deny({ id, reason }))) { toast.success("Denial recorded"); onClose(); } }}>
      <PickField label="Reason the payer gave" value={reason} onChange={setReason} options={(lists?.denialReasons ?? []).map((r) => ({ value: r, label: r }))} error={errorOf(error, "reason")} />
    </FormDialog>
  );
}
function AppealDialog({ id, draft, onClose }: { id: string; draft: string; onClose: () => void }) {
  const [appeal, { isLoading, error }] = api.useAppealClaimMutation();
  const [body, setBody] = useState(draft);
  return (
    <FormDialog open wide onClose={onClose} title="Appeal the denial" note="The text is a start that fits the payer’s reason. Read it and change what is not right." submit="Save the appeal" busy={isLoading} error={otherError(error, ["text"])} onSubmit={async () => { if ("data" in (await appeal({ id, text: body }))) { toast.success("Appealed"); onClose(); } }}>
      <AreaField label="Text" rows={10} value={body} onChange={(e) => setBody(e.target.value)} error={errorOf(error, "text")} />
    </FormDialog>
  );
}
function PayDialog({ id, left, onClose }: { id: string; left: number; onClose: () => void }) {
  const [pay, { isLoading, error }] = api.usePayClaimMutation();
  const { values, text, set } = useForm({ amount: String(left / 100), method: "Bank transfer" });
  return (
    <FormDialog open onClose={onClose} title="Record a payment" note={`${usd(left)} is open.`} submit="Record it" busy={isLoading} error={otherError(error, ["amountCents", "method"])} onSubmit={async () => {
      const amount = Number(values.amount.replace(",", "."));
      if ("data" in (await pay({ id, amountCents: values.amount.trim() ? Math.round(amount * 100) : NaN, method: values.method }))) { toast.success("Payment recorded"); onClose(); }
    }}>
      <TextField label="Amount" before="$" inputMode="decimal" autoFocus error={errorOf(error, "amountCents")} {...text("amount")} />
      <PickField label="How it was paid" value={values.method} onChange={(v) => set("method", v)} options={["Bank transfer", "Card", "Check", "Cash"].map((m) => ({ value: m, label: m }))} error={errorOf(error, "method")} />
    </FormDialog>
  );
}
