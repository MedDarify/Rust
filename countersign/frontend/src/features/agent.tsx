"use client";

import { CircleDollarSign, ListChecks, PenLine, Play, Undo2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { BackLink } from "@/components/shared/back-link";
import { AgentMark, Figure, Figures, Load, PageHead, Panel, Tag } from "@/components/shared/bits";
import { errorOf, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { LogList } from "@/components/shared/log-list";
import { amountOf, SlipState } from "@/components/slip/parts";
import { Button } from "@/components/ui/button";
import { ago, dayFromNow, fromCents, num, toCents, usdRound } from "@/lib/format";
import { AGENTS } from "@/lib/names";
import { useAgent, useCan, useSend, type AgentDetail } from "@/lib/queries";
import type { Agent } from "@/lib/types";
import { PauseSwitch, sayRun, type RunReport } from "./agents";

export function AgentPage() {
  const { kind } = useParams<{ kind: string }>();
  const q = useAgent(kind);
  return <><BackLink href="/app/agents">Agents</BackLink><Load q={q}>{(d) => <Page d={d} />}</Load></>;
}

function Page({ d }: { d: AgentDetail }) {
  const { agent: a, stats: s } = d;
  const info = AGENTS[a.kind];
  const run = useSend<RunReport>();
  const may = useCan("approver");
  const max = Math.max(1, ...d.days.map((x) => x.n));
  return (
    <>
      <PageHead title={<span className="flex items-center gap-3"><AgentMark kind={a.kind} className="size-11 rounded-lg [&_svg]:size-5.5" />{info.name} agent{a.paused && <Tag>Paused</Tag>}</span>} note={`${info.job}. ${a.last_run_at ? `Last check ${ago(a.last_run_at)}.` : "It has not run yet."}`}>
        <PauseSwitch agent={a} />
        {may && <Button size="lg" disabled={a.paused || run.isPending} onClick={() => run.mutate({ path: `/agents/${a.kind}/run` }, { onSuccess: sayRun })}><Play />{run.isPending ? "Checking" : "Check now"}</Button>}
      </PageHead>
      <Figures className="mb-4">
        <Figure icon={ListChecks} tone="brand" label="Tasks, last 7 days" value={num(s.tasks)} chart={<span aria-hidden className="flex h-8 max-sm:hidden items-end gap-0.5">{d.days.map((x) => <span key={x.ago} title={`${dayFromNow(-x.ago)}: ${x.n}`} className="w-2 rounded-t-[3px]" style={{ height: `${Math.max(8, (x.n / max) * 100)}%`, background: info.color }} />)}</span>} />
        <Figure icon={PenLine} tone="ink" label="Slips signed, last 30 days" value={num(s.signed + s.alone)}>{num(s.alone)} by your guardrails</Figure>
        <Figure icon={Undo2} tone="warn" label="Sent back" value={num(s.rejected)}>Last 30 days</Figure>
        <Figure icon={CircleDollarSign} tone="plain" label="Worth, by its own estimate" value={usdRound(s.impact_cents)}>From signed slips, last 30 days</Figure>
      </Figures>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid gap-3 max-lg:order-2">
          <Panel title="Its slips" action={s.waiting > 0 && <Button variant="outline" nativeButton={false} render={<Link href="/app/approvals" />}>{num(s.waiting)} to sign</Button>}>
            {d.slips.length ? (
              <ul>
                {d.slips.slice(0, 8).map((x) => (
                  <li key={x.id} className="flex items-center gap-3 border-b py-2.5 text-sm first:pt-0 last:border-0 last:pb-0">
                    <span className="min-w-0 flex-1"><Link href={`/app/approvals?slip=${x.id}${x.status === "waiting" ? "" : "&view=done"}`} className="block truncate font-medium underline-offset-4 hover:underline">{x.title}</Link><span className="text-soft">{amountOf(x)}, {ago(x.created_at)}</span></span>
                    <SlipState slip={x} />
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-soft">No slips yet.</p>}
          </Panel>
          <Panel title="What it did"><LogList lines={d.log.slice(0, 12)} /></Panel>
        </div>
        <Guardrails key={JSON.stringify(a)} a={a} />
      </div>
    </>
  );
}

const LIMIT: Partial<Record<Agent["kind"], string>> = { stock: "Largest order it may place alone", care: "Largest refund it may pay alone", risk: "Largest order it may hold alone" };

function Guardrails({ a }: { a: Agent }) {
  const may = useCan("admin");
  const send = useSend({ quiet: true });
  const f = useForm({ auto: a.auto_approve, amount: fromCents(a.amount_limit_cents), percent: String(a.percent_limit), sure: a.min_confidence });
  const v = f.values;
  const whole = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : -1);
  const cents = toCents(v.amount);
  const limit = LIMIT[a.kind];
  const changed = v.auto !== a.auto_approve || v.amount !== fromCents(a.amount_limit_cents) || v.percent !== String(a.percent_limit) || v.sure !== a.min_confidence;
  return (
    <Panel title="Guardrails" note={`It watches: ${AGENTS[a.kind].watches.toLowerCase()}.`} className="max-lg:order-1">
      <form noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: `/agents/${a.kind}`, method: "PATCH", body: { auto_approve: v.auto, amount_limit_cents: Number.isNaN(cents) ? -1 : cents, percent_limit: whole(v.percent), min_confidence: v.sure } }, { onSuccess: () => toast.success("Guardrails saved") }); }}>
        <SwitchField label="May act alone" hint="When every check below passes. You can undo it for 24 hours." checked={v.auto} disabled={!may} onChange={(x) => f.set("auto", x)} />
        {limit && <TextField label={limit} before="$" inputMode="decimal" disabled={!may} error={errorOf(send.error, "amount_limit_cents")} {...f.text("amount")} />}
        {a.kind === "pricing" && <TextField label="Largest price change it may make alone" after="%" inputMode="numeric" disabled={!may} error={errorOf(send.error, "percent_limit")} {...f.text("percent")} />}
        <label className="grid gap-2 text-sm">
          <span className="flex items-baseline justify-between font-medium">{a.kind === "risk" ? "Holds from a risk score of" : "Has to be this sure"}<output className="figure text-lg">{v.sure}{a.kind === "risk" ? "" : "%"}</output></span>
          <input type="range" min={40} max={99} value={v.sure} disabled={!may} onChange={(e) => f.set("sure", Number(e.target.value))} className="w-full accent-[var(--brand)]" />
          <span className="text-xs text-soft">{a.kind === "risk" ? "Lower stops more orders, also good ones." : "Higher means more slips for you and fewer surprises."}</span>
        </label>
        {may ? changed && <SubmitButton busy={send.isPending} className="justify-self-start">Save guardrails</SubmitButton> : <p className="text-sm text-soft">Only admins change guardrails.</p>}
      </form>
    </Panel>
  );
}
