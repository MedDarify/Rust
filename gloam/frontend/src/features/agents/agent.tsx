"use client";

import { Check, Loader2, Play, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Choices, Empty, Failed, Load, Loading, PageHead, Panel, Stat, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { AreaField, errorOf, otherError, PickField, SubmitButton, SwitchField, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import type { AgentTemplate, AgentView, Every } from "@/gen/views";
import { act } from "@/lib/act";
import { count, share } from "@/lib/format";
import { useParam } from "@/lib/hooks";
import { scheduleText, WEEKDAYS } from "@/lib/names";
import { when } from "@/lib/time";
import { api, type NewAgent } from "@/store/api";
import { useRunNow } from "./agents";
import { AgentMark, RunRows } from "./bits";

const FIELDS = ["name", "instructions", "fileId", "threshold", "at"];

/** What can be set on an agent, for a new one and for an old one. */
function Settings({ template: t, start, submit, busy, error, onSubmit }: { template: AgentTemplate; start: NewAgent; submit: string; busy: boolean; error: unknown; onSubmit: (v: NewAgent) => void }) {
  const [v, setV] = useState(start);
  const { data: files } = api.useFilesQuery({ kind: "SHEET", sort: "name" });
  const set = <K extends keyof NewAgent>(k: K, x: NewAgent[K]) => setV({ ...v, [k]: x });
  const every = v.schedule.every;
  return (
    <form noValidate onSubmit={(e) => (e.preventDefault(), onSubmit(v))} className="grid gap-5">
      <TextField label="Name" value={v.name} onChange={(e) => set("name", e.target.value)} error={errorOf(error, "name")} />
      {(t.needsFile || t.kind === "ASK") && <PickField label={t.needsFile ? "Which table it reads" : "Which file it reads first"} value={v.fileId ?? ""} onChange={(x) => set("fileId", x || null)} options={[...(t.needsFile ? [] : [{ value: "", label: "The whole library" }]), ...(files?.files ?? []).map((f) => ({ value: f.id, label: f.name }))]} error={errorOf(error, "fileId")} />}
      {t.kind === "WATCH" && <TextField label="Tell me when something is this far under target" type="number" min={1} max={90} after="%" value={v.threshold ?? 10} onChange={(e) => set("threshold", Number(e.target.value))} error={errorOf(error, "threshold")} />}
      <AreaField label={t.kind === "ASK" ? "What to ask each time" : "Anything it should know"} value={v.instructions} onChange={(e) => set("instructions", e.target.value)} maxLength={4000} placeholder={t.kind === "ASK" ? "What are the average hours by topic in the support tickets?" : "Optional"} error={errorOf(error, "instructions")} />
      <div className="grid gap-3">
        <span className="text-sm font-medium">When it runs</span>
        <Choices<Every> label="When it runs" value={every} onChange={(x) => set("schedule", { ...v.schedule, every: x })} options={[{ value: "MANUAL", label: "By hand" }, { value: "HOUR", label: "Hourly" }, { value: "DAY", label: "Daily" }, { value: "WEEK", label: "Weekly" }]} />
        {(every === "DAY" || every === "WEEK") && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-2 gap-3">
            {every === "WEEK" && <PickField label="Day" value={String(v.schedule.weekday)} onChange={(x) => set("schedule", { ...v.schedule, weekday: Number(x) })} options={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: String(d), label: WEEKDAYS[d] }))} />}
            <TextField label="Time" type="time" value={v.schedule.at} onChange={(e) => set("schedule", { ...v.schedule, at: e.target.value })} hint="On the workspace’s clock" error={errorOf(error, "at", "schedule")} />
          </motion.div>
        )}
      </div>
      {t.kind === "INBOX" && <SwitchField label="Ask before every answer" hint="When this is off, it sends simple answers alone. Money, contracts and unhappy people still come to you." checked={v.askFirst} onChange={(x) => set("askFirst", x)} />}
      {!!otherError(error, FIELDS) && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad-ink">{otherError(error, FIELDS)}</p>}
      <SubmitButton busy={busy} className="w-fit">{submit}</SubmitButton>
    </form>
  );
}

export function StepsList({ t }: { t: AgentTemplate }) {
  return (
    <ol className="relative grid gap-3 text-sm">
      {t.steps.map((s, i) => <motion.li key={s} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }} className="flex items-center gap-3"><span className="figure grid size-6 shrink-0 place-items-center rounded-full bg-well text-xs">{i + 1}</span>{s}</motion.li>)}
    </ol>
  );
}

export function NewAgentPage() {
  const q = api.useTemplatesQuery();
  const [kind, setKind] = useParam("kind", "");
  const [add, { isLoading, error, reset }] = api.useAddAgentMutation();
  const router = useRouter();
  return (
    <>
      <PageHead back={{ href: "/app/agents", name: "Agents" }} title="New agent" note="Pick what it should do. You can change everything later." />
      <Load q={q}>
        {(list) => {
          const t = list.find((x) => x.kind === kind);
          return (
            <div className={cn("grid gap-4", t && "lg:grid-cols-[20rem_minmax(0,1fr)]")}>
              <ul className={cn("grid content-start gap-3", t ? "max-lg:hidden" : "sm:grid-cols-2 lg:grid-cols-3")}>
                {list.map((x) => (
                  <motion.li key={x.kind} layout transition={{ type: "spring", stiffness: 360, damping: 34 }}>
                    <button type="button" aria-pressed={x === t} onClick={() => (reset(), setKind(x.kind))} className={cn("glass ring-focus flex w-full gap-3 rounded-2xl p-4 text-left outline-2 transition-transform hover:-translate-y-0.5", x === t ? "outline-brand" : "outline-transparent", !t && "min-h-44 flex-col")}>
                      <AgentMark kind={x.kind} className="size-10" /><span className="min-w-0"><span className="block font-medium">{x.name}</span><span className="mt-0.5 block text-[0.8125rem] leading-snug text-soft">{x.about}</span></span>
                      {!t && <span className="mt-auto text-xs text-soft">{scheduleText(x.schedule)}</span>}
                    </button>
                  </motion.li>
                ))}
              </ul>
              {t && (
                <motion.div key={t.kind} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 300, damping: 30 }} className="grid content-start gap-4">
                  <Panel title={t.name} note={t.about} action={<Button variant="ghost" size="sm" className="lg:hidden" onClick={() => setKind("")}>Others</Button>}><StepsList t={t} /><p className="mt-4 flex gap-2 rounded-xl bg-well px-3.5 py-2.5 text-[0.8125rem]"><Check className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />{t.asks}</p></Panel>
                  <Panel><Settings key={t.kind} template={t} start={{ kind: t.kind, name: t.name, instructions: "", schedule: t.schedule, askFirst: true, active: true, fileId: null, threshold: t.kind === "WATCH" ? 10 : null }} submit="Create the agent" busy={isLoading} error={error} onSubmit={async (v) => {
                    const r = await add(v);
                    if (r.data) router.replace(`/app/agents/${r.data.id}`);
                  }} /></Panel>
                </motion.div>
              )}
            </div>
          );
        }}
      </Load>
    </>
  );
}

function AgentBody({ a }: { a: AgentView }) {
  const { data: templates } = api.useTemplatesQuery();
  const runs = api.useRunsQuery({ agentId: a.id }, { pollingInterval: 10_000, skipPollingIfUnfocused: true });
  const [change, changing] = api.useChangeAgentMutation();
  const [drop, { isLoading: dropping }] = api.useDropAgentMutation();
  const [asking, setAsking] = useState(false);
  const { runNow, running } = useRunNow();
  const router = useRouter();
  const t = templates?.find((x) => x.kind === a.kind);
  return (
    <>
      <PageHead back={{ href: "/app/agents", name: "Agents" }} title={<span className="flex items-center gap-3"><AgentMark kind={a.kind} className="size-10" />{a.name}</span>} note={a.about} action={<><Button variant="ghost" size="icon" className="glass-strong" onClick={() => setAsking(true)}><Trash2 /><span className="sr-only">Delete this agent</span></Button><Button variant="ghost" className="glass-strong" onClick={() => act(change({ id: a.id, active: !a.active }), a.active ? "Turned off" : "Turned on")}>{a.active ? "Turn off" : "Turn on"}</Button><Button disabled={running} onClick={() => runNow(a.id)}>{running ? <Loader2 className="animate-spin" /> : <Play />}Run now</Button></>} />
      <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Runs" value={a.runs} show={count} />
        <Stat label="Finished well" value={a.runs ? a.done / a.runs : 0} show={share} />
        <Stat label="Time saved, about" value={a.minutes / 60} show={(n) => `${count(n, 1)} h`} />
        <div className="glass rounded-2xl p-4"><dt className="text-[0.8125rem] text-soft">Next run</dt><dd className="mt-2 text-lg font-medium">{a.active && a.nextRunAt ? when(a.nextRunAt) : <Tag>{a.active ? "By hand" : "Turned off"}</Tag>}<span className="mt-1 block text-xs font-normal text-soft">{scheduleText(a.schedule)}</span></dd></div>
      </dl>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel title="Runs"><Load q={runs}>{(list) => (list.length ? <RunRows runs={list} showAgent={false} /> : <Empty title="It has not run yet">Press “Run now” to see what it does.</Empty>)}</Load></Panel>
        <div className="grid content-start gap-4">
          {t && <Panel title="What it does"><StepsList t={t} />{a.file && <p className="mt-4 text-[0.8125rem] text-soft">Reads <Link href={`/app/library?file=${a.file.id}`} className="font-medium text-ink underline underline-offset-4">{a.file.name}</Link></p>}</Panel>}
          {t && <Panel title="Settings"><Settings key={JSON.stringify([a.name, a.schedule, a.askFirst])} template={t} start={{ kind: a.kind, name: a.name, instructions: a.instructions, schedule: a.schedule, askFirst: a.askFirst, active: a.active, fileId: a.file?.id ?? null, threshold: a.threshold }} submit="Save" busy={changing.isLoading} error={changing.error} onSubmit={({ name, instructions, schedule, askFirst, fileId, threshold }) => void act(change({ id: a.id, name, instructions, schedule, askFirst, fileId, threshold }), "Saved")} /></Panel>}
        </div>
      </div>
      <Confirm open={asking} onClose={() => setAsking(false)} title={`Delete ${a.name}?`} action="Delete" busy={dropping} onConfirm={async () => {
        if (await act(drop(a.id), "Agent deleted")) router.replace("/app/agents");
      }}>Its runs and everything that still waits for a yes are gone too. Documents it wrote stay.</Confirm>
    </>
  );
}
export function AgentPage({ id }: { id: string }) {
  const { data, error, refetch } = api.useAgentQuery(id);
  if (data) return <AgentBody a={data} />;
  return <div className="lg:pt-14">{error ? <Failed error={error} retry={refetch} /> : <Loading />}</div>;
}
