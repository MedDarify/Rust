"use client";

import { FlaskConical, Lock, Power, ScrollText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { AgentMark, AGENTS } from "@/components/agents/parts";
import { ProposalCard } from "@/components/agents/proposal";
import { WorkBars } from "@/components/charts/charts";
import { Card, Choices, Empty, Load, Panel, StateTag, Tag } from "@/components/shared/bits";
import { FormDialog } from "@/components/shared/form";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { act } from "@/lib/act";
import { count, plural } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { LEVELS, levelName, PROPOSAL } from "@/lib/names";
import { length } from "@/lib/time";
import type { AgentFile, Capability } from "@/lib/types";
import { api } from "@/store/api";
import { Decisions } from "./agents";

export function AgentPage({ id }: { id: string }) {
  const q = api.useAgentQuery(id);
  const name = AGENTS[id.toUpperCase()]?.name ?? "Agent";
  return q.data ? <Detail key={id} file={q.data} /> : <Page crumbs={[{ name: "Agents", href: "/app/agents" }, { name }]} title={name}><Load q={q}>{() => null}</Load></Page>;
}

function Detail({ file }: { file: AgentFile }) {
  const { agent: a, capabilities, waiting, recent, days } = file;
  const can = useCan();
  const { data: all } = api.useAgentsQuery();
  const [turn, { isLoading }] = api.useSwitchAgentMutation();
  const sum = days.reduce((n, d) => ({ auto: n.auto + d.auto, yes: n.yes + d.approved, no: n.no + d.dismissed }), { auto: 0, yes: 0, no: 0 });
  return (
    <Page
      crumbs={[{ name: "Agents", href: "/app/agents" }, { name: a.name }]}
      title={<span className="flex items-center gap-3.5"><AgentMark agent={a.key} className="size-12 rounded-2xl [&>svg]:size-6" />{a.name}</span>}
      tag={!a.on ? <Tag>Switched off</Tag> : all?.paused ? <Tag tone="warn">Paused</Tag> : <Tag tone="good">At work</Tag>}
      note={`${a.job}.`}
      actions={<><Button variant="outline" nativeButton={false} render={<Link href={`/app/agents/log?q=${encodeURIComponent(a.name)}`} />}><ScrollText />Log</Button>{can("agents") && <Button variant={a.on ? "outline" : "default"} disabled={isLoading} onClick={() => act(turn({ key: a.key, on: !a.on }), a.on ? `${a.name} is off` : `${a.name} is on`)}><Power />{a.on ? "Switch off" : "Switch on"}</Button>}</>}
    >
      <div className="grid gap-4">
        <TwoWeeks {...sum} waiting={a.waiting} minutes={a.minutes} />
        <Panel title="What this agent may do" note="Pick how far it goes for each task. A new setting can be tried on old cases first.">
          <ul className="grid grid-cols-1 gap-1.5">{capabilities.map((c) => <Skill key={`${c.key} ${c.level} ${c.guard}`} skill={c} may={can("agents")} />)}</ul>
        </Panel>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-4">
            <WorkBars days={days} />
            {waiting.length > 0 && <Panel tone="agent" title={waiting.length === 1 ? "One question for you" : `${count(waiting.length)} questions for you`}><ul className="grid gap-2 lg:grid-cols-2">{waiting.map((p) => <li key={p.id} className="grid"><ProposalCard proposal={p} compact /></li>)}</ul></Panel>}
          </div>
          <Panel title="Last decisions">{recent.length ? <Decisions proposals={recent} /> : <Empty title="No decision so far" />}</Panel>
        </div>
      </div>
    </Page>
  );
}

/** Two weeks of ideas in one bar: done alone, approved, dismissed. */
function TwoWeeks({ auto, yes, no, waiting, minutes }: { auto: number; yes: number; no: number; waiting: number; minutes: number }) {
  const all = auto + yes + no;
  const parts = [{ name: "Done alone", n: auto, color: "var(--c2)" }, { name: "You approved", n: yes, color: "var(--c1)" }, { name: "You dismissed", n: no, color: "var(--c3)" }];
  return (
    <Panel>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 xl:grid-cols-5">
        <Num label="Ideas in 14 days" value={count(all)} />
        {parts.map((p) => <Num key={p.name} label={p.name} color={p.color} value={count(p.n)} note={all ? `${Math.round((p.n / all) * 100)}%` : undefined} />)}
        <Num label="Work saved in 7 days" value={minutes ? length(minutes) : "none"} note={waiting ? `${plural(waiting, "idea")} still open` : "estimated"} />
      </dl>
      {all > 0 && <div aria-hidden className="mt-5 flex h-2 gap-0.5">{parts.filter((p) => p.n).map((p) => <span key={p.name} className="min-w-1 rounded-full" style={{ background: p.color, flexGrow: p.n }} />)}</div>}
    </Panel>
  );
}
const Num = ({ label, value, note, color }: { label: string; value: string; note?: string; color?: string }) => <div className="min-w-0"><dt className="flex items-center gap-1.5 text-[0.8125rem] text-soft">{color && <span aria-hidden className="size-2 rounded-full" style={{ background: color }} />}{label}</dt><dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2"><span className="thin figure text-[2rem] leading-10">{value}</span>{note && <span className="text-xs text-soft">{note}</span>}</dd></div>;

const rank = (level: string) => LEVELS.findIndex((l) => l.key === level);
/** One task with its five levels. Nothing is saved before somebody presses a button. */
export function Skill({ skill: c, may }: { skill: Capability; may: boolean }) {
  const [level, setLevel] = useState(c.level);
  const [guard, setGuard] = useState(String(c.guard));
  const [trying, setTrying] = useState(false);
  const [save, { isLoading }] = api.useSetLevelMutation();
  const n = Number(guard);
  const changed = level !== c.level || guard !== String(c.guard);
  const fixed = c.most === c.level && c.most !== "AUTO" ? `This task never goes further than “${levelName(c.most)}”.` : "";
  return (
    <li className="rounded-xl bg-sheet p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-56 flex-1"><h3 className="text-sm font-medium">{c.name}</h3><p className="mt-0.5 text-[0.8125rem] text-soft">{c.note}</p></div>
        <div role="radiogroup" aria-label={`${c.name}: how far may it go?`} className="flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-well p-0.5 [scrollbar-width:none]">
          {LEVELS.map((l, i) => {
            const over = i > rank(c.most);
            return <button key={l.key} type="button" role="radio" aria-checked={level === l.key} disabled={!may || over} title={over ? "Not possible for this task" : l.note} onClick={() => setLevel(l.key)} className={cn("ring-focus inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] whitespace-nowrap", level === l.key ? "bg-sheet font-medium shadow-sm dark:bg-line" : over ? "text-soft/60 line-through" : "text-soft enabled:hover:text-ink")}>{l.key === "APPROVE" && <Lock aria-hidden className={cn("size-3", level === l.key && "text-brand-ink")} />}{l.name}</button>;
          })}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3 text-[0.8125rem] text-soft">
        {c.unit ? <label className="flex items-center gap-2">{c.limit}<Input type="number" min={0} value={guard} disabled={!may} onChange={(e) => setGuard(e.target.value)} className="figure h-8 w-20 text-ink" />{c.unit}</label> : <span>{LEVELS[rank(level)]?.note}</span>}
        <span className="ml-auto">{changed ? "" : fixed || (c.week ? `${plural(c.week, "decision")} in 7 days` : "No decision in 7 days")}</span>
        {changed && <span className="flex flex-wrap gap-1.5"><Button variant="ghost" size="sm" onClick={() => { setLevel(c.level); setGuard(String(c.guard)); }}>Back</Button><Button variant="outline" size="sm" onClick={() => setTrying(true)}><FlaskConical />Try it on old cases</Button><Button size="sm" disabled={isLoading || !Number.isInteger(n) || n < 0} onClick={() => act(save({ key: c.key, level, guard: n }), "Saved")}>Save</Button></span>}
      </div>
      {trying && <Trial skill={c} level={level} guard={Number.isInteger(n) ? n : c.guard} onClose={() => setTrying(false)} />}
    </li>
  );
}

const SPANS = [{ value: "7", label: "7 days" }, { value: "14", label: "14 days" }, { value: "60", label: "60 days" }];
/** Plays old decisions again with the new setting. */
function Trial({ skill: c, level, guard, onClose }: { skill: Capability; level: string; guard: number; onClose: () => void }) {
  const [days, setDays] = useState("14");
  const q = api.useTryLevelQuery({ key: c.key, level, guard, days: Number(days) });
  const [save, { isLoading }] = api.useSetLevelMutation();
  return (
    <FormDialog open wide onClose={onClose} title="Tried on old cases" note={`“${c.name}” with ${levelName(level)}${c.unit ? ` and ${guard} ${c.unit}` : ""}, played over real decisions. Nothing was sent and nobody was asked.`} submit="Use this setting" busy={isLoading} onSubmit={async () => { if (await act(save({ key: c.key, level, guard }), "The new setting works from now on")) onClose(); }}>
      <Choices label="How far back" value={days} onChange={setDays} options={SPANS} />
      <Load q={q} rows={1}>
        {(r) => (
          <>
            <p className="rounded-xl bg-tint p-3.5 text-sm font-medium" aria-live="polite">{r.advice}</p>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Result label="Cases" value={count(r.cases)} />
              <Result label="It does alone" value={count(r.run)} note={r.cases ? `${Math.round((r.run / r.cases) * 100)}%` : ""} />
              <Result label="Same as a person" value={r.agrees + r.against ? `${Math.round((r.agrees / (r.agrees + r.against)) * 100)}%` : "none"} note={r.against ? `${r.against} different` : ""} />
              <Result label="Work saved" value={r.minutes ? length(r.minutes) : "none"} note="estimated" />
            </dl>
            {r.differ.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-medium">{r.against > r.differ.length ? `${r.differ.length} of ${r.against} cases` : r.against === 1 ? "The case" : `The ${r.against} cases`} where a person had said no</h3>
                <ul className="grid gap-px overflow-hidden rounded-xl border bg-line">{r.differ.map(({ proposal: p, person }) => <li key={p.id} className="flex items-center justify-between gap-3 bg-sheet px-3.5 py-2.5 text-[0.8125rem]"><span className="min-w-0"><span className="block truncate font-medium">{p.title}</span><span className="block truncate text-xs text-soft">{[p.effect, p.score > 0 && `fits ${p.score} of 100`, p.reason].filter(Boolean).join(", ")}</span></span><StateTag of={PROPOSAL} value={person} /></li>)}</ul>
              </div>
            )}
          </>
        )}
      </Load>
    </FormDialog>
  );
}
const Result = ({ label, value, note }: { label: string; value: string; note?: string }) => <Card className="bg-panel"><dt className="text-xs text-soft">{label}</dt><dd className="mt-0.5"><span className="thin figure text-2xl">{value}</span>{note && <span className="block text-xs text-soft">{note}</span>}</dd></Card>;
