"use client";

import { ArrowRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { AgentMark, Choices, Empty, Load, PageHead, Pager, Panel, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { act } from "@/lib/act";
import { plural, usd } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { AGENTS, SUGGESTIONS } from "@/lib/names";
import { ago } from "@/lib/time";
import type { Agent, Suggestion } from "@/lib/types";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";

export function AgentsPage() {
  const [tab, setTab] = useParam<"waiting" | "done" | "rules">("tab", "waiting", ["waiting", "done", "rules"]);
  const [run, { isLoading }] = api.useRunAgentsMutation();
  const { data } = api.useSuggestionsQuery({ show: "waiting", page: 0 }, POLL);
  const edit = useCan()("agents", "edit");
  return (
    <>
      <PageHead title="Agents" note="Six helpers look at the live numbers and suggest one step at a time. Nothing happens until a person approves it.">
        <Choices label="View" value={tab} onChange={setTab} options={[{ value: "waiting", label: "Waiting", count: data?.total }, { value: "done", label: "Decided" }, { value: "rules", label: "Rules" }]} />
        {edit && <Button variant="outline" size="lg" disabled={isLoading} onClick={() => act(run(), "The agents have looked again")}><RefreshCw className={cn(isLoading && "animate-spin")} />Look now</Button>}
      </PageHead>
      {tab === "rules" ? <Rules edit={edit} /> : <List key={tab} show={tab} />}
    </>
  );
}

function List({ show }: { show: "waiting" | "done" }) {
  const [page, setPage] = useState(0);
  const q = api.useSuggestionsQuery({ show, page }, POLL);
  return (
    <Load q={q}>
      {(d) => d.suggestions.length ? (
        <>
          <ul className={cn("grid gap-3 lg:gap-4", show === "waiting" && "md:grid-cols-2 xl:grid-cols-3")}>{d.suggestions.map((s) => (show === "waiting" ? <Waiting key={s.id} s={s} /> : <Done key={s.id} s={s} />))}</ul>
          <Pager page={d.page} pages={d.pages} onChange={setPage} />
        </>
      ) : <Empty title={show === "waiting" ? "Nothing to decide" : "No decisions yet"} className="bg-sheet">{show === "waiting" ? "The agents look again every few minutes. New suggestions show up here." : "Approved and dismissed suggestions are kept here."}</Empty>}
    </Load>
  );
}

function Waiting({ s }: { s: Suggestion }) {
  return (
    <li className="lift relative flex flex-col rounded-2xl bg-sheet p-5">
      <div className="flex items-center gap-3"><AgentMark kind={s.agent} /><p className="flex-1 text-sm font-medium">{AGENTS[s.agent].name}</p>{!s.mine && <Tag>For another role</Tag>}</div>
      <h2 className="wide mt-4 text-lg leading-6 font-semibold"><Link href={`/app/agents/${s.id}`} className="ring-focus rounded-sm after:absolute after:inset-0 after:rounded-2xl">{s.title}</Link></h2>
      <p className="mt-1.5 text-sm leading-relaxed text-soft">{s.summary}</p>
      <p className="mt-auto flex items-center justify-between gap-3 pt-5 text-xs text-soft"><span>{s.decideBy ? `Decide ${ago(s.decideBy).startsWith("in") ? ago(s.decideBy) : "now"}` : "No deadline"}{s.costCents ? `, costs ${usd(s.costCents)}` : ""}</span><ArrowRight className="size-4 text-ink" aria-hidden /></p>
    </li>
  );
}

function Done({ s }: { s: Suggestion }) {
  return (
    <li className="lift relative flex items-center gap-4 rounded-2xl bg-sheet p-4 text-sm">
      <AgentMark kind={s.agent} />
      <div className="min-w-0 flex-1"><p className="font-medium"><Link href={`/app/agents/${s.id}`} className="ring-focus rounded-sm after:absolute after:inset-0 after:rounded-2xl">{s.title}</Link></p><p className="text-soft">{s.reason ? `“${s.reason}”` : s.summary}</p></div>
      <div className="shrink-0 text-right"><Tag tone={SUGGESTIONS[s.status].tone}>{SUGGESTIONS[s.status].name}</Tag><p className="mt-1 text-xs text-soft max-sm:hidden">{s.decidedBy ? `${s.decidedBy}, ` : ""}{s.decidedAt && ago(s.decidedAt)}</p></div>
    </li>
  );
}

function Rules({ edit }: { edit: boolean }) {
  const q = api.useAgentsQuery();
  return <Load q={q}>{(list) => <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((a) => <li key={a.kind}><Rule a={a} edit={edit} /></li>)}</ul>}</Load>;
}

function Rule({ a, edit }: { a: Agent; edit: boolean }) {
  const [change, { isLoading }] = api.useChangeAgentMutation();
  const [limit, setLimit] = useState(a.limit);
  const decided = a.approved + a.dismissed;
  const show = (n: number) => (a.rule.unit === "dollars" ? usd(n * 100) : a.rule.unit === "percent" ? `${n}%` : `${n} ${a.rule.unit}`);
  return (
    <Panel className="flex h-full flex-col">
      <div className="flex items-start gap-3"><AgentMark kind={a.kind} className="size-11" /><div className="min-w-0 flex-1"><h2 className="font-semibold">{a.name}</h2><p className="text-sm text-soft">{a.about}</p></div><Switch aria-label={`${a.name} agent`} checked={a.on} disabled={!edit || isLoading} onCheckedChange={(on) => act(change({ kind: a.kind, on }), `${a.name} is ${on ? "on" : "off"}`)} /></div>
      <div className={cn("mt-5 rounded-xl bg-muted p-4", !a.on && "opacity-55")}>
        <p className="flex justify-between gap-3 text-sm"><span id={`rule-${a.kind}`}>{a.rule.label}</span><b className="figure shrink-0 font-semibold">{show(limit)}</b></p>
        <Slider aria-labelledby={`rule-${a.kind}`} className="mt-4" min={a.rule.min} max={a.rule.max} step={a.rule.unit === "dollars" ? 25 : 1} value={[limit]} disabled={!edit || !a.on} onValueChange={(v) => setLimit(Array.isArray(v) ? v[0] : Number(v))} onValueCommitted={async (v) => { const n = Array.isArray(v) ? v[0] : Number(v); if (n !== a.limit && !(await act(change({ kind: a.kind, limit: n }), "Saved"))) setLimit(a.limit); }} />
      </div>
      <p className="mt-auto pt-4 text-xs text-soft">{decided ? `People approved ${a.approved} of ${plural(decided, "suggestion")}.` : "No decisions yet."} {a.lastRunAt ? `Looked ${ago(a.lastRunAt)}.` : ""}</p>
    </Panel>
  );
}
