"use client";

import { ChevronLeft, ChevronRight, CircleAlert, FilePenLine, Loader2, Mail, PenLine, Send, SkipForward, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { KindMark, Tag } from "@/components/shared/bits";
import { AreaField, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import type { AgentKind, ApprovalView, RunLine } from "@/gen/views";
import { act } from "@/lib/act";
import { plural, took } from "@/lib/format";
import { AGENTS, RUNS } from "@/lib/names";
import { when } from "@/lib/time";
import { api } from "@/store/api";

export const AgentMark = ({ kind, className }: { kind: AgentKind; className?: string }) => <KindMark icon={AGENTS[kind].icon} color={AGENTS[kind].color} className={className} />;
export const RunTag = ({ run }: { run: Pick<RunLine, "state"> }) => <Tag tone={RUNS[run.state].tone}>{run.state === "RUNNING" && <Loader2 className="size-3 animate-spin" aria-hidden />}{RUNS[run.state].name}</Tag>;

export function RunRows({ runs, showAgent = true }: { runs: RunLine[]; showAgent?: boolean }) {
  return (
    <ul className="-mx-2">
      {runs.map((r) => (
        <li key={r.id}>
          <Link href={`/app/runs/${r.id}`} className="ring-focus flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-panel">
            {showAgent && <AgentMark kind={r.kind} />}
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{showAgent ? r.agent : r.summary || RUNS[r.state].name}</span><span className="block truncate text-xs text-soft">{showAgent ? r.summary : r.trigger === "MANUAL" ? `Started by ${r.by}` : "By schedule"}</span></span>
            <span className="figure shrink-0 text-right text-xs text-soft max-sm:hidden">{when(r.startedAt)}<span className="block">{took(r.ms)}</span></span>
            <RunTag run={r} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const DO = {
  SEND_MAIL: { icon: Mail, yes: "Approve and send", done: "Sent" },
  DELETE_FILE: { icon: Trash2, yes: "Approve and delete", done: "Deleted" },
  RENAME_FILE: { icon: FilePenLine, yes: "Approve and rename", done: "Renamed" },
} as const;

/** One thing an agent will only do after a yes. A letter can be changed first. */
export function ApprovalCard({ approval: a, showAgent }: { approval: ApprovalView; showAgent?: boolean }) {
  const [decide, { isLoading }] = api.useDecideMutation();
  const [edit, setEdit] = useState(false);
  const [subject, setSubject] = useState(a.subject ?? "");
  const [body, setBody] = useState(a.body ?? "");
  const { icon: Icon, yes, done } = DO[a.kind];
  const letter = a.kind === "SEND_MAIL";
  return (
    <motion.article layout="position" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 60, transition: { duration: 0.22 } }} transition={{ type: "spring", stiffness: 340, damping: 32 }} className="relative rounded-2xl border bg-sheet p-4">
      <header className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-warn-soft text-warn-ink"><Icon className="size-[1.125rem]" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 className="leading-snug font-medium">{a.title}</h3>
          <p className="mt-0.5 flex items-start gap-1.5 text-[0.8125rem] text-soft"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{a.why}</p>
        </div>
        {showAgent && <Link href={`/app/runs/${a.runId}`} className="ring-focus shrink-0 rounded-sm text-xs text-soft underline-offset-4 hover:underline">{a.agent}</Link>}
      </header>
      {a.from && <blockquote className="mt-3 line-clamp-4 border-l-2 border-line pl-3 text-[0.8125rem] whitespace-pre-line text-soft">{a.from}</blockquote>}
      {letter && (edit ? (
        <div className="mt-3 grid gap-3"><TextField label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} /><AreaField label="Letter" value={body} onChange={(e) => setBody(e.target.value)} className="[&_textarea]:min-h-44" /></div>
      ) : (
        <div className="mt-3 rounded-xl bg-well/70 p-3.5 text-sm"><p className="text-xs text-soft">To {a.to}</p><p className="mt-1 font-medium">{subject}</p><p className="mt-2 leading-relaxed whitespace-pre-line">{body}</p></div>
      ))}
      {a.state === "WAITING" ? (
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          <Button disabled={isLoading} onClick={() => act(decide({ id: a.id, yes: true, ...(letter && { subject, body }) }), done)}>{isLoading ? <Loader2 className="animate-spin" /> : letter ? <Send /> : <Icon />}{yes}</Button>
          {letter && <Button variant="outline" onClick={() => setEdit(!edit)}><PenLine />{edit ? "Look at it" : "Edit"}</Button>}
          <Button variant="ghost" disabled={isLoading} onClick={() => act(decide({ id: a.id, yes: false }), "Skipped")}><SkipForward />Skip</Button>
        </div>
      ) : <p className="mt-3 text-[0.8125rem] text-soft">{a.state === "APPROVED" ? done : "Skipped"} by {a.decidedBy}, {a.decidedAt && when(a.decidedAt)}</p>}
    </motion.article>
  );
}
export function Approvals({ list, showAgent }: { list: ApprovalView[]; showAgent?: boolean }) {
  return <div className="grid gap-3"><AnimatePresence mode="popLayout" initial={false}>{list.map((a) => <ApprovalCard key={a.id} approval={a} showAgent={showAgent} />)}</AnimatePresence></div>;
}

/** The same cards as a pile: one at a time, so ten letters do not push everything else away. */
export function ApprovalPile({ list }: { list: ApprovalView[] }) {
  const [at, setAt] = useState(0);
  const i = Math.min(at, list.length - 1);
  const step = (n: number) => setAt((i + n + list.length) % list.length);
  return (
    <div>
      <div className="relative" style={{ paddingBottom: Math.min(2, list.length - 1) * 8 }}>
        {list.length > 2 && <span aria-hidden className="absolute inset-x-6 bottom-0 h-16 rounded-2xl border bg-sheet/50" />}
        {list.length > 1 && <span aria-hidden className="absolute inset-x-3 h-16 rounded-2xl border bg-sheet/80" style={{ bottom: (Math.min(2, list.length - 1) - 1) * 8 }} />}
        <AnimatePresence mode="popLayout" initial={false}><ApprovalCard key={list[i].id} approval={list[i]} showAgent /></AnimatePresence>
      </div>
      {list.length > 1 && <div className="mt-3 flex items-center justify-center gap-3 text-[0.8125rem] text-soft"><Button variant="ghost" size="icon-sm" onClick={() => step(-1)}><ChevronLeft /><span className="sr-only">The one before</span></Button><span className="figure">{i + 1} of {list.length}</span><Button variant="ghost" size="icon-sm" onClick={() => step(1)}><ChevronRight /><span className="sr-only">The next one</span></Button></div>}
    </div>
  );
}

/** Runs of the last two weeks, one small bar for a day. */
export function Spark({ days, className }: { days: number[]; className?: string }) {
  const most = Math.max(1, ...days);
  return (
    <span role="img" aria-label={`${plural(days.reduce((a, b) => a + b, 0), "run")} in ${days.length} days`} className={cn("flex h-7 items-end gap-[3px]", className)}>
      {days.map((n, i) => <motion.span key={i} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: i * 0.025, duration: 0.4 }} className={cn("w-[5px] origin-bottom rounded-full", n ? "bg-[var(--c1)]" : "bg-well")} style={{ height: n ? `${25 + (n / most) * 75}%` : "4px" }} />)}
    </span>
  );
}
