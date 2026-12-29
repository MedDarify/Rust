"use client";

import { Check, CircleAlert, Clock, FileText, Hourglass, Loader2, OctagonX, Play } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { cn } from "cn";
import { Failed, Loading, PageHead, Panel, Row, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import type { RunStep } from "@/gen/views";
import { act } from "@/lib/act";
import { count, took } from "@/lib/format";
import { date, clock } from "@/lib/time";
import { api } from "@/store/api";
import { useRunNow } from "./agents";
import { AgentMark, Approvals, RunTag } from "./bits";

const LOOK: Record<RunStep["state"], { icon: typeof Check; className: string; name: string }> = {
  DONE: { icon: Check, className: "bg-good-soft text-good", name: "Done" },
  RUNNING: { icon: Loader2, className: "bg-tint text-brand-ink [&_svg]:animate-spin", name: "Working" },
  WAITING: { icon: Hourglass, className: "bg-warn-soft text-warn-ink", name: "Waits for you" },
  FAILED: { icon: CircleAlert, className: "bg-bad-soft text-bad-ink", name: "Failed" },
  LATER: { icon: Clock, className: "bg-well text-soft", name: "Later" },
};
const ITEM = { WAITING: "Waits", DONE: "Done", SKIPPED: "Skipped" } as const;

function Timeline({ steps }: { steps: RunStep[] }) {
  return (
    <ol>
      {steps.map((s, i) => {
        const { icon: Icon, className, name } = LOOK[s.state];
        return (
          <motion.li key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: s.state === "LATER" ? 0.6 : 1, y: 0 }} transition={{ delay: i * 0.09 }} className="relative flex gap-4 pb-6 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden className="absolute top-10 bottom-1 left-[1.1875rem] w-px overflow-hidden bg-line"><motion.span initial={{ scaleY: 0 }} animate={{ scaleY: s.state === "DONE" ? 1 : 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.35 }} className="absolute inset-0 origin-top bg-good" /></span>}
            <motion.span key={s.state} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 18, delay: i * 0.09 }} className={cn("grid size-10 shrink-0 place-items-center rounded-full", className)}><Icon className="size-[1.125rem]" aria-hidden /></motion.span>
            <div className="min-w-0 flex-1 pt-1.5">
              <p className="flex flex-wrap items-baseline gap-x-3"><span className="font-medium">{s.name}</span><span className="sr-only">{name}</span><span className="figure text-xs text-soft">{s.tool}{s.state === "DONE" && `, ${took(s.ms)}`}</span></p>
              {!!s.tags?.length && <p className="mt-2 flex flex-wrap gap-1.5">{s.tags.map((t) => <Tag key={t}>{t}</Tag>)}</p>}
              {!!s.items?.length && (
                <ul className="mt-2.5 grid gap-1.5">{s.items.map((x, k) => <li key={k} className="flex items-start gap-3 rounded-xl bg-panel px-3 py-2 text-sm"><span className="min-w-0 flex-1"><span className="block break-words">{x.title}</span>{x.note && <span className="block text-xs text-soft">{x.note}</span>}</span>{x.state && <Tag tone={x.state === "DONE" ? "good" : x.state === "WAITING" ? "warn" : "plain"}>{ITEM[x.state]}</Tag>}</li>)}</ul>
              )}
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}

export function RunPage({ id }: { id: number }) {
  const first = api.useRunQuery(id);
  const live = first.data?.state === "RUNNING";
  const { data: run, error, refetch } = api.useRunQuery(id, { pollingInterval: live ? 700 : 15_000, skipPollingIfUnfocused: true });
  const [stop, { isLoading: stopping }] = api.useStopRunMutation();
  const { runNow, running } = useRunNow();
  if (!run) return <div className="lg:pt-14">{error ? <Failed error={error} retry={refetch} /> : <Loading />}</div>;
  const waiting = run.approvals.filter((a) => a.state === "WAITING");
  const decided = run.approvals.filter((a) => a.state !== "WAITING");
  const open = run.state === "RUNNING" || run.state === "WAITING";
  return (
    <>
      <PageHead back={{ href: `/app/agents/${run.agentId}`, name: run.agent }} title={<span className="flex flex-wrap items-center gap-3"><AgentMark kind={run.kind} className="size-10" />Run {run.id}<RunTag run={run} /></span>} note={run.summary} action={open ? <Button variant="ghost" className="glass-strong" disabled={stopping} onClick={() => act(stop(run.id), "Stopped")}><OctagonX />Stop this run</Button> : <Button disabled={running} onClick={() => runNow(run.agentId)}><Play />Run again</Button>} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-4">
          {waiting.length > 0 && <Panel title="It needs your yes" note="Read it, change it if you like, and decide."><Approvals list={waiting} /></Panel>}
          <Panel title="What it did"><Timeline steps={run.list} /></Panel>
          {decided.length > 0 && <Panel title="Already decided"><Approvals list={decided} /></Panel>}
        </div>
        <div className="grid content-start gap-4">
          {run.doc && <Link href={`/app/documents/${run.doc.id}`} className="glass ring-focus flex items-center gap-3 rounded-2xl p-4 transition-transform hover:-translate-y-0.5"><span className="grid size-10 place-items-center rounded-lg bg-tint text-brand-ink"><FileText className="size-5" aria-hidden /></span><span className="min-w-0"><span className="block truncate font-medium">{run.doc.title}</span><span className="block text-xs text-soft">The document it wrote</span></span></Link>}
          <Panel title="Details">
            <dl>
              <Row label="Started">{date(run.startedAt)}, {clock(run.startedAt)}</Row>
              <Row label="By">{run.trigger === "SCHEDULE" ? "Schedule" : run.by}</Row>
              <Row label="Working time"><span className="figure">{took(run.ms)}</span></Row>
              <Row label="Steps"><span className="figure">{run.list.filter((s) => s.state === "DONE").length} of {run.list.length}</span></Row>
              <Row label="Credits"><span className="figure">{count(run.credits)}</span></Row>
            </dl>
          </Panel>
        </div>
      </div>
    </>
  );
}
