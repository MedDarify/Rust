"use client";

import { Check, FlaskConical, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { VanishInput } from "@/components/aceternity/vanish-input";
import { DotColumns, ServerChart } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { Empty, Load, Loading, Panel, StateTag, Tag } from "@/components/shared/bits";
import { useClinics } from "@/components/shared/clinic";
import { AreaField, errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { Rise } from "@/components/shared/pieces";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { act } from "@/lib/act";
import { count, plural } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { FINDINGS, LEVELS, named, targetPage } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { ago, date, readDays } from "@/lib/time";
import type { Answer, Finding, Node, Rule, Sure } from "@/lib/types";
import { api } from "@/store/api";

export function Findings() {
  const q = api.useFindingsQuery();
  const [look, { isLoading }] = api.useLookMutation();
  const can = useCan();
  return (
    <Section part="Findings" title={q.data ? (q.data.open.length ? `${plural(q.data.open.length, "thing needs", "things need")} a decision` : "Nothing needs a decision") : "Findings"} note={q.data && `Suture read ${count(q.data.claims)} claims and ${count(q.data.bookings)} bookings ${ago(q.data.lookedAt)}. It only suggests. You decide.`} action={can("intelligence", "edit") && <Button size="lg" variant="outline" disabled={isLoading} onClick={() => act(look(), "Looked again")}><RefreshCw className={cn(isLoading && "animate-spin")} />Look again</Button>}>
      <Load q={q}>
        {(d) => d.open.length ? <ol className="overflow-hidden rounded-xl border bg-sheet">{d.open.map((f, i) => <FindingRow key={f.id} f={f} big={i === 0} />)}</ol> : <Empty title="All clear">When the numbers leave their usual path, you read it here first.</Empty>}
      </Load>
    </Section>
  );
}
function FindingRow({ f, big }: { f: Finding; big?: boolean }) {
  const { nameOf } = useClinics();
  return (
    <li className="relative border-b last:border-0 hover:bg-muted">
      <div className="grid gap-x-8 gap-y-2 p-4 sm:grid-cols-[1fr_auto] sm:p-5">
        <div className="min-w-0">
          <h2 className={cn("say", big ? "text-2xl sm:text-[1.75rem] sm:leading-9" : "text-xl")}><Link href={`/app/intelligence/${f.id}`} className="outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{f.title}</Link></h2>
          <p className="mt-1.5 max-w-[70ch] text-sm text-soft">{f.summary}</p>
        </div>
        <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-1"><span className="numeral text-2xl">{f.impact}</span><span className="text-xs text-soft">{f.clinicId ? nameOf(f.clinicId) : "All clinics"}</span></div>
      </div>
    </li>
  );
}

export function FindingPage({ id }: { id: string }) {
  const q = api.useFindingQuery(id);
  return <><BackLink href="/app/intelligence">Findings</BackLink><Load q={q}>{(f) => <FindingView f={f} />}</Load></>;
}
function FindingView({ f }: { f: Finding }) {
  const [asks, setAsks] = useState<"yes" | "no" | null>(null);
  const can = useCan();
  const router = useRouter();
  const open = f.status === "OPEN";
  // Two kinds of advice Suture can carry out itself. The others open the page where a person does it.
  const does = /^(SEND_CLAIMS|FILL_DAY)/.test(f.target);
  return (
    <>
      <header className="mb-6 grid gap-x-10 gap-y-4 lg:grid-cols-[1fr_auto] lg:items-end">
        <div><h1 className="say max-w-[24ch] text-[2rem] leading-[1.08] sm:text-5xl">{f.title}</h1><p className="mt-3 max-w-[64ch] text-soft sm:text-lg">{f.summary}</p></div>
        <div className="lg:text-right"><p className="numeral text-4xl">{f.impact}</p><p className="text-sm text-soft">found {ago(f.foundAt)}</p></div>
      </header>
      {open ? can("intelligence", "edit") && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {does ? <Button size="lg" onClick={() => setAsks("yes")}>{f.action}</Button> : <Button size="lg" onClick={() => router.push(targetPage(f.target))}>{f.action}</Button>}
          {!does && <Button size="lg" variant="outline" onClick={() => setAsks("yes")}><Check />Mark as done</Button>}
          <Button size="lg" variant="ghost" onClick={() => setAsks("no")}>Not useful</Button>
        </div>
      ) : <p className="mb-6 flex flex-wrap items-center gap-2 text-sm text-soft"><StateTag of={FINDINGS} value={f.status} />{f.decidedBy && `by ${f.decidedBy} on ${date(f.decidedAt)}.`} {f.note}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="grid gap-4">
          {f.map.length > 0 && <Panel title="How it hangs together" note="From what was counted to what is only a guess."><NodeMap nodes={f.map} /></Panel>}
          {f.chart.length > 0 && <Panel title={f.chartTitle}><DotColumns slices={f.chart} name={f.chartTitle} /></Panel>}
          <Panel title="The numbers behind it"><ul className="divide-y">{f.facts.map((x) => <li key={x.label} className="flex items-baseline justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0"><span className="text-soft">{x.label}</span><span className="text-right"><span className="font-semibold">{x.target ? <Link href={targetPage(x.target)} className="ring-focus rounded-sm underline decoration-quiet underline-offset-4 hover:decoration-ink">{readDays(x.value)}</Link> : readDays(x.value)}</span>{x.note && <span className="block text-xs text-soft">{readDays(x.note)}</span>}</span></li>)}</ul></Panel>
        </div>
        <SurePanel sure={f.sure} unproven={f.unproven} />
      </div>
      {asks && <DecideDialog f={f} yes={asks === "yes"} does={does} onClose={() => setAsks(null)} />}
    </>
  );
}
function DecideDialog({ f, yes, does, onClose }: { f: Finding; yes: boolean; does: boolean; onClose: () => void }) {
  const [decide, { isLoading, error }] = api.useDecideMutation();
  const { values, text } = useForm({ note: "" });
  return (
    <FormDialog open onClose={onClose} title={yes ? (does ? `${f.action}?` : "Is this taken care of?") : "Dismiss this finding?"} note={yes ? (does ? "Suture does it right away, in your name." : "It moves to the decided ones.") : "Suture does not bring it up again unless the numbers change."} submit={yes ? (does ? f.action : "Mark as done") : "Dismiss"} busy={isLoading} error={otherError(error, ["note"])} onSubmit={async () => { if ("data" in (await decide({ id: f.id, yes, ...values }))) onClose(); }}>
      <AreaField label={yes ? "Note" : "Why is it not useful?"} hint="Others can read it later. You can leave it empty." error={errorOf(error, "note")} {...text("note")} />
    </FormDialog>
  );
}

/** How sure each statement is. Counted things come first, guesses last. */
export function SurePanel({ sure, unproven }: { sure: Sure[]; unproven: string }) {
  return (
    <Panel title="How sure this is">
      <ul className="grid gap-4">
        {sure.map((s) => {
          const { name, about } = LEVELS[s.level] ?? { name: s.level, about: "" };
          return <li key={s.label}><div className="flex items-start justify-between gap-3 text-sm"><span>{s.label}</span><Level level={s.level} /></div><span aria-hidden className="mt-2 block h-1 rounded-sm bg-well"><span className={cn("block h-full", s.level === "MEASURED" ? "rounded-sm bg-[var(--c1)]" : s.level === "LIKELY" ? "stitch text-warn" : "stitch text-quiet")} style={{ width: `${Math.max(4, s.score * 100)}%` }} /></span><p className="mt-1 text-xs text-soft">{name === "Measured" ? about : `${about}. About ${Math.round(s.score * 100)} in 100.`}</p></li>;
        })}
      </ul>
      {unproven && <p className="mt-5 flex gap-2.5 border-t pt-4 text-sm text-soft"><FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />{readDays(unproven)}</p>}
    </Panel>
  );
}
const Level = ({ level }: { level: string }) => { const { name, tone } = named(LEVELS, level); return <Tag tone={tone}>{name}</Tag>; };

/** The chain of causes. A solid stitch joins what was counted, a dashed box is a guess. */
function NodeMap({ nodes }: { nodes: Node[] }) {
  const kids = (id: string) => nodes.filter((n) => n.parent === id);
  const branch = (n: Node, depth: number, last: boolean): React.ReactNode => (
    <li key={n.id} className="relative">
      {depth > 0 && <><span aria-hidden className={cn("stitch-down absolute -top-2 -left-6 w-0.5 text-quiet", last ? "h-8" : "bottom-0")} /><span aria-hidden className={cn("absolute top-6 -left-6 h-0.5 w-6 stitch", n.level === "MEASURED" ? "text-green" : "text-quiet")} /></>}
      <div className={cn("flex items-center justify-between gap-4 rounded-lg border px-3.5 py-2.5", n.level === "MEASURED" ? "bg-sheet" : n.level === "LIKELY" ? "border-dashed border-warn bg-sheet" : "hatch border-dashed text-soft")}><span className="text-sm">{n.label}</span><span className="numeral shrink-0 text-lg text-ink">{n.value}</span></div>
      {kids(n.id).length > 0 && <ul className="mt-2 ml-12 grid gap-2">{kids(n.id).map((k, i, all) => branch(k, depth + 1, i === all.length - 1))}</ul>}
    </li>
  );
  return <ul className="grid gap-2">{kids("").map((n) => branch(n, 0, true))}</ul>;
}

/* Asking */
export function Ask() {
  const [ask, { isLoading, error }] = api.useAskMutation();
  const q = api.useQuestionsQuery();
  const router = useRouter();
  const send = async (text: string) => {
    const r = await ask({ text, after: "" });
    if (r.data) router.push(`/app/intelligence/ask/${r.data.id}`);
  };
  const ideas = q.data?.ideas ?? ["Why did Eastgate collect less last month?"];
  return (
    <Section part="Findings" title="What do you want to know?" note="Answers come from your claims, bookings and shifts. Each one shows what it compared and how sure it is.">
      <div className="max-w-3xl">
        <VanishInput label="Your question" placeholders={ideas} disabled={isLoading} onSend={send} />
        {isLoading && <p role="status" className="mt-3 animate-pulse text-sm text-soft">Reading the claims and the calendar</p>}
        {error !== undefined && <p role="alert" className="mt-3 text-sm text-bad-ink">{messageOf(error)}</p>}
        <ul className="mt-4 flex flex-wrap gap-2">{ideas.map((i) => <li key={i}><button type="button" disabled={isLoading} onClick={() => send(i)} className="ring-focus rounded-lg border bg-sheet px-3 py-2 text-left text-sm hover:bg-muted">{i}</button></li>)}</ul>
      </div>
      {q.data && q.data.rows.length > 0 && <section className="mt-9 max-w-3xl"><h2 className="mb-2 font-semibold">Asked before</h2><ul className="overflow-hidden rounded-xl border bg-sheet">{q.data.rows.map((r) => <li key={r.id} className="border-b last:border-0"><Link href={`/app/intelligence/ask/${r.id}`} className="flex justify-between gap-4 px-4 py-2.5 text-sm outline-none hover:bg-muted focus-visible:bg-muted"><span className="min-w-0 truncate">{r.question}</span><span className="shrink-0 text-xs text-soft">{ago(r.askedAt)}</span></Link></li>)}</ul></section>}
    </Section>
  );
}

export function AnswerPage({ id }: { id: string }) {
  const q = api.useAnswerQuery(id);
  return <><BackLink href="/app/intelligence/ask">Ask</BackLink><Load q={q}>{(a) => <AnswerView key={a.id} a={a} />}</Load></>;
}
function AnswerView({ a }: { a: Answer }) {
  const [ask, { isLoading, error }] = api.useAskMutation();
  const router = useRouter();
  const send = async (text: string) => {
    const r = await ask({ text, after: a.id });
    if (r.data) router.push(`/app/intelligence/ask/${r.data.id}`);
  };
  return (
    <>
      <p className="mb-3 w-fit max-w-full rounded-lg bg-mint px-3 py-1.5 text-sm">{a.question}</p>
      <h1 className="say max-w-[24ch] text-[2rem] leading-[1.08] sm:text-5xl">{a.headline}</h1>
      <p className="mt-4 max-w-[68ch] whitespace-pre-line sm:text-lg">{readDays(a.text)}</p>
      <div className={cn("mt-7 grid items-start gap-4", a.charts.length + a.steps.length > 0 ? "xl:grid-cols-[1.7fr_1fr]" : "max-w-3xl")}>
        <div className="grid min-w-0 gap-4 empty:hidden">
          {a.charts.map((c, i) => <Rise key={c.title} i={i} className="min-w-0"><Panel title={c.title} note={c.note}><ServerChart chart={c} /></Panel></Rise>)}
          {a.steps.length > 0 && <Panel title="What you can do now"><ul className="divide-y">{a.steps.map((s) => <li key={s.title} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"><span className="min-w-0"><span className="block font-medium">{s.title}</span><span className="text-sm text-soft">{readDays(s.note)}</span></span><Button variant="outline" nativeButton={false} render={<Link href={targetPage(s.target)} />}>{s.label}</Button></li>)}</ul></Panel>}
        </div>
        <div className="grid gap-4">
          {a.sure.length > 0 && <SurePanel sure={a.sure} unproven={a.unproven} />}
          {(a.compared.length > 0 || a.sources.length > 0) && <Panel title="What was compared"><dl>{[...a.compared, ...a.sources].map((f) => <div key={f.label} className="flex justify-between gap-4 border-b py-2 text-sm last:border-0"><dt className="text-soft">{f.target ? <Link href={targetPage(f.target)} className="ring-focus rounded-sm underline underline-offset-4">{f.label}</Link> : f.label}</dt><dd className="text-right font-medium">{readDays(f.value)}</dd></div>)}</dl></Panel>}
        </div>
      </div>
      <section aria-label="Ask on" className="mt-8 max-w-3xl">
        <VanishInput label="Ask on" placeholders={a.ideas.length ? a.ideas : ["And the month before?"]} disabled={isLoading} onSend={send} />
        {isLoading && <Loading rows={1} className="mt-4" />}
        {error !== undefined && <p role="alert" className="mt-3 text-sm text-bad-ink">{messageOf(error)}</p>}
        <ul className="mt-3 flex flex-wrap gap-2">{a.ideas.map((i) => <li key={i}><button type="button" disabled={isLoading} onClick={() => send(i)} className="ring-focus rounded-lg border bg-sheet px-3 py-2 text-left text-sm hover:bg-muted">{i}</button></li>)}</ul>
      </section>
    </>
  );
}

export function Decided() {
  const q = api.useFindingsQuery();
  return (
    <Section part="Findings" title="What was decided" note="Who decided, when, and what they wrote.">
      <Load q={q}>{(d) => d.decided.length ? <ul className="overflow-hidden rounded-xl border bg-sheet">{d.decided.map((f) => <li key={f.id} className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b p-4 last:border-0 hover:bg-muted"><span className="min-w-0 flex-1 basis-64"><Link href={`/app/intelligence/${f.id}`} className="font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{f.title}</Link><span className="mt-0.5 block text-sm text-soft">{f.decidedBy && `${f.decidedBy}, ${date(f.decidedAt)}.`} {f.note}</span></span><span className="figure text-sm">{f.impact}</span><StateTag of={FINDINGS} value={f.status} /></li>)}</ul> : <Empty title="Nothing was decided yet">Approve or dismiss a finding, and it is kept here.</Empty>}</Load>
    </Section>
  );
}

export function Rules() {
  const q = api.useRulesQuery();
  return (
    <Section part="Findings" title="What Suture looks for" note="Turn a rule off, or change when it speaks up. The change counts from the next look.">
      <Load q={q}>{(d) => <ul className="overflow-hidden rounded-xl border bg-sheet">{d.rules.map((r) => <RuleRow key={r.kind} r={r} />)}</ul>}</Load>
    </Section>
  );
}
/** " deposits", " deposit" for one, and "%" right behind its number. */
const unitOf = (r: Rule) => (r.unit.startsWith("%") ? r.unit : ` ${r.limit === 1 ? r.unit.replace(/^(\w+)s\b/, "$1") : r.unit}`);
function RuleRow({ r }: { r: Rule }) {
  const [save, { isLoading }] = api.useSaveRuleMutation();
  const [change, setChange] = useState(false);
  const can = useCan();
  const edit = can("intelligence", "edit");
  return (
    <li className={cn("flex flex-wrap items-center gap-x-6 gap-y-3 border-b p-4 last:border-0 sm:px-5", !r.active && "text-soft")}>
      <span className="min-w-0 flex-1 basis-72"><span className="block font-medium">{r.name}</span><span className="text-sm text-soft">{r.about}</span></span>
      <span className="basis-52 text-sm">Speaks up from <span className="font-semibold">{count(r.limit)}</span>{unitOf(r)}{r.found > 0 && <span className="block text-xs text-soft">{plural(r.found, "open finding")} now</span>}</span>
      {edit && <span className="flex items-center gap-4"><Button variant="ghost" onClick={() => setChange(true)}>Change</Button><Switch aria-label={r.name} checked={r.active} disabled={isLoading} onCheckedChange={(active) => act(save({ kind: r.kind, active, limit: r.limit }), active ? "Rule is on" : "Rule is off")} /></span>}
      {change && <RuleForm r={r} onClose={() => setChange(false)} />}
    </li>
  );
}
function RuleForm({ r, onClose }: { r: Rule; onClose: () => void }) {
  const [save, { isLoading, error }] = api.useSaveRuleMutation();
  const { values, text } = useForm({ limit: String(r.limit) });
  return <FormDialog open onClose={onClose} title={r.name} note={r.about} submit="Save" busy={isLoading} error={otherError(error, ["limit"])} onSubmit={async () => { if ("data" in (await save({ kind: r.kind, active: r.active, limit: Number(values.limit) || 0 }))) onClose(); }}><TextField label={`Speak up from how many ${r.unit}`} type="number" min={1} max={1000} autoFocus error={errorOf(error, "limit")} {...text("limit")} /></FormDialog>;
}
