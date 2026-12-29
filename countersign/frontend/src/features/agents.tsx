"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { AgentMark, Load, PageHead, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ago, num, plural, usdRound } from "@/lib/format";
import { AGENTS } from "@/lib/names";
import { useAgents, useCan, useSend } from "@/lib/queries";
import type { Agent } from "@/lib/types";

export type RunReport = { checked: number; raised: number; auto_approved: number };
export const sayRun = (r: RunReport) => toast.success(`Checked ${num(r.checked)} things`, { description: r.raised || r.auto_approved ? [r.raised && `${plural(r.raised, "new slip")} for you`, r.auto_approved && `${r.auto_approved} signed by your guardrails`].filter(Boolean).join(", ") : "Nothing new to sign." });

/** What the agent may do alone, in one sentence. */
export function ruleOf(a: Agent) {
  if (!a.auto_approve) return "Always asks you first";
  switch (a.kind) {
    case "stock": return `Orders up to ${usdRound(a.amount_limit_cents)} alone`;
    case "pricing": return `Changes prices by up to ${a.percent_limit}% alone`;
    case "care": return `Refunds up to ${usdRound(a.amount_limit_cents)} alone`;
    case "risk": return `Holds orders up to ${usdRound(a.amount_limit_cents)} alone`;
    default: return `Fixes pages alone when ${a.min_confidence}% sure`;
  }
}

export function AgentsPage() {
  const agents = useAgents();
  const run = useSend<RunReport>();
  const may = useCan("approver");
  return (
    <>
      <PageHead title="Agents" note="Five sets of rules that check your store every 15 minutes. They write you a slip, or act alone inside your limits if you allow it.">
        {may && <Button size="lg" disabled={run.isPending} onClick={() => run.mutate({ path: "/agents/run" }, { onSuccess: sayRun })}><Play />{run.isPending ? "Checking" : "Check now"}</Button>}
      </PageHead>
      <Load q={agents}>
        {(list) => (
          <>
          <ul className="overflow-hidden rounded-xl bg-sheet lift">
            {list.map(({ agent: a, stats: s }) => (
              <li key={a.id} className="grid gap-x-6 gap-y-4 border-b p-4 last:border-0 sm:p-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center">
                <div className="flex gap-4">
                  <AgentMark kind={a.kind} className="size-11 rounded-lg [&_svg]:size-5.5" />
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold"><Link href={`/app/agents/${a.kind}`} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">{AGENTS[a.kind].name}</Link>{a.paused && <Tag>Paused</Tag>}{s.waiting > 0 && <Tag tone="warn">{plural(s.waiting, "slip")} for you</Tag>}</h2>
                    <p className="text-sm text-soft">{AGENTS[a.kind].job}</p>
                    <p className="mt-2 text-sm">{ruleOf(a)}</p>
                  </div>
                </div>
                <dl className="grid grid-cols-3 gap-4 max-lg:pl-15">
                  <Small label="Tasks" value={num(s.tasks)} />
                  <Small label="Signed" value={num(s.signed + s.alone)} />
                  <Small label="Sent back" value={num(s.rejected)} />
                </dl>
                <div className="flex items-center justify-between gap-4 max-lg:pl-15 lg:w-44 lg:justify-end">
                  <span className="text-xs text-soft">{a.last_run_at ? `Checked ${ago(a.last_run_at)}` : "Not run yet"}</span>
                  <PauseSwitch agent={a} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 px-1 text-xs text-soft">Tasks count the last 7 days. Signed and sent back count the last 30.</p>
          </>
        )}
      </Load>
    </>
  );
}

const Small = ({ label, value }: { label: string; value: string }) => <div><dt className="text-xs text-soft">{label}</dt><dd className="figure text-lg font-medium">{value}</dd></div>;

export function PauseSwitch({ agent: a }: { agent: Agent }) {
  const send = useSend();
  const may = useCan("admin");
  const name = AGENTS[a.kind].name;
  // While the change is on its way, show where it is going.
  const on = send.isPending ? a.paused : !a.paused;
  return <Switch aria-label={`${name} agent is on`} checked={on} disabled={!may || send.isPending} onCheckedChange={(v) => send.mutate({ path: `/agents/${a.kind}`, method: "PATCH", body: { paused: !v } }, { onSuccess: () => toast(v ? `${name} agent is on` : `${name} agent is paused`) })} />;
}
