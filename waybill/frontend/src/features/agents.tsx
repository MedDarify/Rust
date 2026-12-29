"use client";

import { Check, CirclePlay, Lock, OctagonPause, ScrollText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { AgentMark } from "@/components/agents/parts";
import { ProposalCard } from "@/components/agents/proposal";
import { Orb } from "@/components/art/logo";
import { Empty, Load, Panel, StateTag, Steps, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { Count, Rise } from "@/components/shared/pieces";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { act } from "@/lib/act";
import { count, plural } from "@/lib/format";
import { useCan, useNow } from "@/lib/hooks";
import { PROPOSAL } from "@/lib/names";
import { ago } from "@/lib/time";
import type { Agent, Guardrail, Overview, Proposal } from "@/lib/types";
import { api } from "@/store/api";

const whole = (n: number) => count(Math.round(n));

export function Agents() {
  const q = api.useAgentsQuery();
  const can = useCan();
  const [asking, setAsking] = useState(false);
  const [pause, { isLoading }] = api.usePauseAgentsMutation();
  return (
    <Page
      crumbs={[{ name: "Agents and numbers" }, { name: "Agents" }]}
      title="Agents"
      note="Six helpers that follow written rules. Each idea shows the numbers it was made from."
      actions={<><Button variant="outline" nativeButton={false} render={<Link href="/app/agents/log" />}><ScrollText />Log</Button>{can("agents") && q.data && (q.data.paused ? <Button disabled={isLoading} onClick={() => act(pause(false), "The agents work again")}><CirclePlay />Let them work again</Button> : <Button variant="dark" disabled={isLoading} onClick={() => setAsking(true)}><OctagonPause />Pause all agents</Button>)}</>}
    >
      <Load q={q} rows={4}>
        {(d) => (
          <div className="grid gap-4">
            <Banner data={d} />
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{d.agents.map((a, i) => <li key={a.key} className="grid grid-cols-1"><Rise i={i} className="grid min-w-0 grid-cols-1"><AgentCard agent={a} paused={d.paused} /></Rise></li>)}</ul>
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <Waiting />
              <Limits rails={d.guardrails} may={can("agents")} />
            </div>
          </div>
        )}
      </Load>
      <Confirm open={asking} onClose={() => setAsking(false)} title="Pause all agents?" action="Pause all agents" busy={isLoading} onConfirm={async () => { if (await act(pause(true), "All agents are paused")) setAsking(false); }}>
        They keep watching and still say what they would do, but nothing happens without a person until you let them work again.
      </Confirm>
    </Page>
  );
}

/** The black board: what they did this week, what they may do alone, and what they ask. */
function Banner({ data: d }: { data: Overview }) {
  const all = d.auto + d.asked;
  const alone = all ? Math.round((d.auto / all) * 100) : 0;
  return (
    <section aria-label="This week" className="grid gap-6 rounded-2xl bg-night p-5 text-white sm:p-7 xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 flex-col justify-between gap-7">
        <div>
          <p className={cn("flex items-center gap-2 text-[0.8125rem]", d.paused ? "text-[#f0ca78]" : "text-night-soft")}><Orb live={!d.paused} />{d.paused ? `Paused by ${d.pausedBy || "somebody"}. Everything waits for a person.` : `${d.agents.filter((a) => a.on).length} agents at work`}</p>
          <p className="thin mt-4 max-w-[34ch] text-[1.75rem] leading-[1.2] text-balance sm:text-[2rem]">{all ? `${count(all)} tasks in 7 days. ${alone}% needed nobody, and ${d.waiting === 1 ? "one waits" : `${count(d.waiting)} wait`} for you.` : "No tasks in the last 7 days."}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-12">
          <Big label="Work saved, estimated" value={d.minutes / 60} after=" h" />
          <Big label="Done alone" value={d.auto} />
          <Big label="You said yes" value={d.accepted} after="%" />
          <Big label="Waiting for you" value={d.waiting} lime={d.waiting > 0} />
        </dl>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:w-[28rem]">
        <Box title="They do alone" items={d.alone} icon={<Check className="size-3.5 text-lime" />} />
        <Box title="They ask you first" items={d.asks} icon={<Lock className="size-3.5 text-[#b5a3ff]" />} />
      </div>
    </section>
  );
}
const Big = ({ label, value, after = "", lime }: { label: string; value: number; after?: string; lime?: boolean }) => <div><dt className="text-xs text-night-soft">{label}</dt><dd className={cn("thin figure mt-1 text-3xl", lime && "text-lime")}><Count value={value} format={whole} />{after}</dd></div>;
const Box = ({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) => (
  <div className="rounded-xl bg-[#232321] p-4"><h2 className="mb-2.5 text-[0.8125rem] font-medium">{title}</h2>{items.length ? <ul className="grid gap-1.5 text-[0.8125rem] text-[#d6d6cf]">{items.map((x) => <li key={x} className="flex gap-2"><span aria-hidden className="mt-0.5 shrink-0">{icon}</span>{x}</li>)}</ul> : <p className="text-[0.8125rem] text-night-soft">Nothing at the moment.</p>}</div>
);

function AgentCard({ agent: a, paused }: { agent: Agent; paused: boolean }) {
  const now = useNow() || (a.lastAt ? Date.parse(a.lastAt) : 0);
  const off = !a.on || paused;
  return (
    <article className={cn("relative flex flex-col rounded-2xl bg-panel p-4 transition-colors hover:bg-well", off && "text-soft")}>
      <div className="flex items-start justify-between"><AgentMark agent={a.key} className={cn("size-9", off && "opacity-50")} />{!a.on ? <Tag>Switched off</Tag> : paused ? <Tag tone="warn">Paused</Tag> : a.waiting ? <Tag tone="warn">{plural(a.waiting, "question")}</Tag> : a.lastAt ? <Tag tone="good">At work</Tag> : <Tag>Nothing to do</Tag>}</div>
      <h2 className="mt-3 text-[0.9375rem] font-medium"><Link href={`/app/agents/${a.key.toLowerCase()}`} className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50">{a.name}</Link></h2>
      <p className="text-[0.8125rem] text-soft">{a.job}.</p>
      <dl className="my-4 grid grid-cols-2 gap-4"><div><dd className="thin figure text-3xl">{count(a.today)}</dd><dt className="text-xs text-soft">{a.today === 1 ? "task today" : "tasks today"}</dt></div><div><dd className="thin figure text-3xl">{a.accepted ? `${Math.round(a.accepted)}%` : "none"}</dd><dt className="text-xs text-soft">{a.accepted ? "of its ideas you approved" : "of its ideas were checked"}</dt></div></dl>
      <div className="mt-auto">
        <p className="flex items-center gap-2 rounded-xl bg-sheet px-3 py-2.5 text-[0.8125rem]">{a.last ? <><span className="truncate">{a.last}</span><span className="figure ml-auto shrink-0 text-xs text-soft">{ago(a.lastAt!, now)}</span></> : <span className="text-soft">It has not found anything so far.</span>}</p>
        <div className="mt-3 flex items-center justify-between text-xs"><span className="text-soft">Done alone in 7 days</span><span className="figure font-medium">{a.autonomy}%</span></div>
        <Steps className="mt-1.5" value={a.autonomy / 100} />
      </div>
    </article>
  );
}

function Waiting() {
  const q = api.useProposalsQuery({ state: "WAITING", size: 6 });
  return (
    <Panel tone="agent" title="These wait for your answer" note={q.data && q.data.total > 6 ? `The 6 most urgent of ${q.data.total}` : undefined}>
      <Load q={q} rows={2}>
        {({ proposals }) => proposals.length ? <ul className="grid gap-2 lg:grid-cols-2">{proposals.map((p) => <li key={p.id} className="grid"><ProposalCard proposal={p} compact /></li>)}</ul> : <Empty title="Nothing waits for you" className="border-tint-line">When an agent needs a yes, it shows up here.</Empty>}
      </Load>
    </Panel>
  );
}

function Limits({ rails, may }: { rails: Guardrail[]; may: boolean }) {
  return (
    <Panel title="Limits for all agents" note="They hold whatever an agent is allowed to do.">
      <ul className="grid gap-1.5">{rails.map((r) => <Rail key={r.key} rail={r} may={may} />)}</ul>
    </Panel>
  );
}
function Rail({ rail: r, may }: { rail: Guardrail; may: boolean }) {
  const [save, { isLoading }] = api.useSaveRailMutation();
  const [value, setValue] = useState(String(r.value));
  const n = Number(value);
  const changed = r.unit !== "" && value !== String(r.value);
  return (
    <li className="rounded-xl bg-sheet p-3.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1"><p className="text-sm font-medium">{r.name}</p><p className="mt-0.5 text-xs text-soft">{r.note}</p></div>
        {r.fixed ? <Lock className="mt-0.5 size-4 text-soft" aria-label="Always on" /> : <Switch aria-label={r.name} checked={r.on} disabled={!may || isLoading} onCheckedChange={(on) => act(save({ key: r.key, on, value: r.value }), on ? `${r.name}: on` : `${r.name}: off`)} />}
      </div>
      {r.unit && r.on && (
        <form className="mt-2.5 flex items-center gap-2 text-[0.8125rem]" onSubmit={(e) => { e.preventDefault(); void act(save({ key: r.key, on: r.on, value: n }), "Limit saved"); }}>
          <Input type="number" min={0} aria-label={`${r.name}, ${r.unit}`} value={value} disabled={!may} onChange={(e) => setValue(e.target.value)} className="figure h-8 w-24" />{r.unit}
          {changed && <Button type="submit" size="sm" variant="dark" className="ml-auto" disabled={isLoading || !Number.isInteger(n) || n < 0}>Save</Button>}
        </form>
      )}
    </li>
  );
}

/** One line for each decision, newest first. */
export function Decisions({ proposals }: { proposals: Proposal[] }) {
  const now = useNow();
  return (
    <ol className="grid gap-1.5">
      {proposals.map((p) => (
        <li key={p.id} className="rounded-xl bg-sheet p-3 text-[0.8125rem]">
          <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block leading-snug font-medium">{p.title}</span><span className="mt-0.5 block text-xs text-soft">{p.state === "AUTO" ? "alone" : p.decidedBy}{p.decidedAt && now ? `, ${ago(p.decidedAt, now)}` : ""}{p.reason && `. ${p.reason}`}</span></span><StateTag of={PROPOSAL} value={p.state} /></div>
        </li>
      ))}
    </ol>
  );
}
