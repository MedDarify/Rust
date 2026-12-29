"use client";

import { ArrowUpRight, Check, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { cn } from "cn";
import { AgentMark, StateTag, Tag } from "@/components/shared/bits";
import { AreaField, FormDialog, useForm } from "@/components/shared/form";
import { MachinePicture } from "@/components/shared/pieces";
import { Button } from "@/components/ui/button";
import { useCan } from "@/lib/hooks";
import { agentOf, SUGGESTIONS, targetPage } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { ago } from "@/lib/time";
import type { Suggestion, WorkCenter } from "@/lib/types";
import { api } from "@/store/api";

/** Approve and reject, with the words that follow. */
function useDecide() {
  const [decide, { isLoading }] = api.useDecideMutation();
  const go = async (s: Suggestion, approve: boolean, reason?: string) => {
    try {
      const done = await decide({ id: s.id, approve, reason }).unwrap();
      if (done.status === "DONE") toast.success("Approved", { description: done.note ?? s.effect });
      else if (done.status === "REJECTED") toast.success("Rejected");
      else toast.error(done.status === "EXPIRED" ? "This is out of date" : "This did not work", { description: done.note });
      return true;
    } catch (e) {
      toast.error(messageOf(e));
      return false;
    }
  };
  return { go, busy: isLoading };
}

/** The picture that fits: the machine it is about, or what the agent looks after. */
const pictureOf = (s: Suggestion, centers: WorkCenter[]) => {
  const machine = centers.find((c) => s.target === `work-centers/${c.id}` || s.title.endsWith(c.name));
  return machine?.kind ?? { SCHEDULER: "MILL", BUYER: "RACK", QUALITY: "INSPECT", MAINTENANCE: "LATHE", ESTIMATOR: "PART" }[s.agent] ?? "MILL";
};

export function RejectDialog({ suggestion, onClose }: { suggestion: Suggestion | null; onClose: () => void }) {
  return suggestion ? <RejectForm key={suggestion.id} suggestion={suggestion} onClose={onClose} /> : null;
}
function RejectForm({ suggestion, onClose }: { suggestion: Suggestion; onClose: () => void }) {
  const { go, busy } = useDecide();
  const { values, text } = useForm({ reason: "" });
  return (
    <FormDialog open onClose={onClose} title="Reject this suggestion" note={suggestion.title} submit="Reject" busy={busy} onSubmit={async () => (await go(suggestion, false, values.reason)) && onClose()}>
      <AreaField label="Why not" hint="Optional. It stays in the history of the agent." maxLength={300} {...text("reason")} />
    </FormDialog>
  );
}

/** A card on the home page: a picture, the reason, and one press to say yes. */
export function SuggestionCard({ s, centers, className }: { s: Suggestion; centers: WorkCenter[]; className?: string }) {
  const can = useCan();
  const { go, busy } = useDecide();
  const mine = can(agentOf(s.agent).area, "edit");
  return (
    <article className={cn("lift flex min-w-0 flex-col rounded-xl bg-sheet p-3 sm:rounded-2xl", className)}>
      <MachinePicture kind={pictureOf(s, centers)} className="h-36" />
      <div className="flex flex-1 flex-col px-1 pt-3">
        <p className="flex items-center justify-between gap-2 text-xs text-soft"><span className="flex items-center gap-1.5"><AgentMark kind={s.agent} className="size-5" />{agentOf(s.agent).name} agent</span><time dateTime={s.createdAt}>{ago(s.createdAt)}</time></p>
        <h3 className="mt-2 line-clamp-2 leading-snug font-semibold">{s.title}</h3>
        <p className="mt-1 line-clamp-3 text-sm text-soft">{s.reason}</p>
        <div className="mt-auto flex gap-1.5 pt-3">
          {mine && <Button size="lg" className="flex-1" disabled={busy} onClick={() => go(s, true)}><Check />Approve</Button>}
          <Button size="lg" variant={mine ? "ghost" : "secondary"} className={mine ? "" : "flex-1"} nativeButton={false} render={<Link href={`/app/agents#${s.id}`} />}>Review</Button>
        </div>
      </div>
    </article>
  );
}

/** Everything about one suggestion: what it saw, what it wants to do, and what a yes changes. */
export function SuggestionPanel({ s, centers, onReject }: { s: Suggestion; centers: WorkCenter[]; onReject: () => void }) {
  const can = useCan();
  const { go, busy } = useDecide();
  const agent = agentOf(s.agent);
  const mine = can(agent.area, "edit");
  const waits = s.status === "PENDING";
  return (
    <article id={s.id} className="lift grid scroll-mt-6 gap-5 rounded-xl bg-sheet p-4 target:ring-2 target:ring-ring sm:rounded-2xl sm:p-5 md:grid-cols-[13rem_1fr]">
      <MachinePicture kind={pictureOf(s, centers)} className="h-40 md:h-full md:min-h-44" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-soft"><span className="flex items-center gap-2"><AgentMark kind={s.agent} className="size-6" />{agent.name} agent</span><time dateTime={s.createdAt}>{ago(s.createdAt)}</time>{waits ? !mine && <Tag>Needs somebody from {agent.area === "floor" ? "the shop floor" : agent.area}</Tag> : <StateTag of={SUGGESTIONS} value={s.status} />}</div>
        <h2 className="mt-2 text-lg leading-snug font-semibold">{s.title}</h2>
        <p className="mt-1 max-w-[70ch] text-sm text-soft">{s.reason}</p>
        <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">{s.facts.map((f) => <div key={f.label} className="min-w-0"><dt className="text-xs text-soft">{f.label}</dt><dd className="mt-0.5 font-medium break-words">{f.value}</dd></div>)}</dl>
        <p className="mt-4 rounded-lg bg-brand-soft px-3 py-2 text-sm"><span className="font-medium">When you approve:</span> {s.effect}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {waits && mine && <><Button size="lg" disabled={busy} onClick={() => go(s, true)}><Check />Approve</Button><Button size="lg" variant="outline" disabled={busy} onClick={onReject}><X />Reject</Button></>}
          <Button size="lg" variant="ghost" nativeButton={false} render={<Link href={targetPage(s.target)} />}>Look at it<ArrowUpRight /></Button>
        </div>
      </div>
    </article>
  );
}
