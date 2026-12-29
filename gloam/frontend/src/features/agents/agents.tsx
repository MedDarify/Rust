"use client";

import { CalendarDays, Loader2, Play, Plus } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "cn";
import { Choices, Empty, Load, PageHead, Panel, Stat } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { AgentView } from "@/gen/views";
import { act } from "@/lib/act";
import { count, plural, share, took } from "@/lib/format";
import { useNow, useParam } from "@/lib/hooks";
import { AGENTS, RUNS, scheduleText, WEEKDAYS } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { addDays, ago, dayOf, hourOf, plainDay, today, when } from "@/lib/time";
import { api } from "@/store/api";
import { AgentMark, ApprovalPile, RunRows, Spark } from "./bits";

export function useRunNow() {
  const [run, { isLoading }] = api.useRunAgentMutation();
  const router = useRouter();
  return { running: isLoading, runNow: async (id: string) => {
    try {
      router.push(`/app/runs/${(await run(id).unwrap()).id}`);
    } catch (e) {
      toast.error(messageOf(e));
    }
  } };
}

function AgentCard({ a, i }: { a: AgentView; i: number }) {
  const [change] = api.useChangeAgentMutation();
  const { runNow, running } = useRunNow();
  return (
    <motion.li initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, type: "spring", stiffness: 280, damping: 28 }} className="glass relative flex flex-col rounded-2xl p-4">
      <div className="flex items-start gap-3">
        <AgentMark kind={a.kind} className="size-10" />
        <div className="min-w-0 flex-1"><Link href={`/app/agents/${a.id}`} className="ring-focus rounded-sm font-medium after:absolute after:inset-0 after:rounded-2xl">{a.name}</Link><p className="mt-0.5 line-clamp-2 text-[0.8125rem] leading-snug text-soft">{a.about}</p></div>
        <Switch className="relative" aria-label={`${a.name} is on`} checked={a.active} onCheckedChange={(active) => act(change({ id: a.id, active }), active ? `${a.name} is on` : `${a.name} is off`)} />
      </div>
      <div className="mt-4 flex items-end justify-between gap-3"><Spark days={a.days} /><p className="figure text-right text-xs text-soft">{plural(a.runs, "run")}{a.minutes > 0 && <span className="block">about {count(a.minutes / 60, 1)} h saved</span>}</p></div>
      <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3">
        <p className="min-w-0 truncate text-xs text-soft">{a.last?.state === "RUNNING" ? "Working now" : a.last?.state === "WAITING" ? "Waits for you" : a.active && a.nextRunAt ? `Next: ${when(a.nextRunAt)}` : a.last ? `Last: ${ago(a.last.startedAt)}` : scheduleText(a.schedule)}</p>
        <Button size="sm" variant="outline" className="relative" disabled={running} onClick={() => runNow(a.id)}>{running ? <Loader2 className="animate-spin" /> : <Play />}Run now</Button>
      </div>
    </motion.li>
  );
}

/** The next seven days: which agent starts when. */
function Week({ agents }: { agents: AgentView[] }) {
  const now = useNow();
  if (!now) return null;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
  const on = agents.filter((a) => a.active);
  const dayAgents = (day: string) => on.filter((a) => a.schedule.every === "DAY" || (a.schedule.every === "WEEK" && a.schedule.weekday === new Date(`${day}T00:00:00Z`).getUTCDay())).filter((a) => day !== dayOf(now) || a.schedule.at > `${String(hourOf(now)).padStart(2, "0")}:00`).sort((a, b) => a.schedule.at.localeCompare(b.schedule.at));
  const others = agents.filter((a) => !a.active || a.schedule.every === "MANUAL" || a.schedule.every === "HOUR");
  return (
    <Panel title="The next seven days">
      <ol className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {days.map((d, i) => {
          const list = dayAgents(d);
          return (
            <li key={d} className={cn("min-h-40 rounded-xl p-2", i ? "bg-panel" : "bg-tint")}>
              <p className="px-1 pb-2 text-xs text-soft"><span className="block text-sm font-medium text-ink">{i ? WEEKDAYS[new Date(`${d}T00:00:00Z`).getUTCDay()] : "Today"}</span>{plainDay(d)}</p>
              <ul className="grid gap-1.5">
                {list.map((a, k) => <motion.li key={a.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 + k * 0.03 }}><Link href={`/app/agents/${a.id}`} style={{ borderColor: AGENTS[a.kind].color }} className="ring-focus block rounded-lg border-l-3 bg-sheet px-2 py-1.5 text-xs leading-tight"><span className="figure text-soft">{a.schedule.at}</span><span className="mt-0.5 block font-medium">{a.name}</span></Link></motion.li>)}
                {!list.length && <li className="px-1 text-xs text-soft">Nothing</li>}
              </ul>
            </li>
          );
        })}
      </ol>
      {others.length > 0 && <p className="mt-4 text-[0.8125rem] text-soft">Not in the calendar: {others.map((a) => `${a.name} (${a.active ? scheduleText(a.schedule).toLowerCase() : "off"})`).join(", ")}</p>}
    </Panel>
  );
}

function Runs() {
  const [state, setState] = useParam<keyof typeof RUNS | "">("state", "");
  const q = api.useRunsQuery({ state }, { pollingInterval: 10_000, skipPollingIfUnfocused: true });
  return (
    <Panel>
      <Choices className="mb-3" label="State" value={state} onChange={setState} options={[{ value: "", label: "All" }, ...(["WAITING", "DONE", "FAILED", "STOPPED"] as const).map((s) => ({ value: s, label: RUNS[s].name }))]} />
      <Load q={q}>{(runs) => (runs.length ? <RunRows runs={runs} /> : <Empty title="No runs here" />)}</Load>
    </Panel>
  );
}

export function Agents() {
  const q = api.useAgentsQuery(undefined, { pollingInterval: 10_000, skipPollingIfUnfocused: true });
  const asks = api.useApprovalsQuery(undefined, { pollingInterval: 10_000, skipPollingIfUnfocused: true });
  const [view, setView] = useParam<"agents" | "runs" | "week">("view", "agents", ["agents", "runs", "week"]);
  const waiting = asks.data?.filter((a) => a.state === "WAITING") ?? [];
  return (
    <>
      <PageHead title="Agents" note="Small jobs that run on their own. They stop and ask before anything that is hard to take back." />
      <Load q={q}>
        {(d) => (
          <>
            <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Runs in 30 days" value={d.numbers.runs} show={count} />
              <Stat label="Finished well" value={d.numbers.success} show={(n) => share(Math.min(1, n))} />
              <Stat label="Usual time" value={d.numbers.ms} show={took} />
              <Stat label="Wait for a yes" value={d.numbers.waiting} show={(n) => count(Math.round(n))} />
            </dl>
            {waiting.length > 0 && <Panel className="mb-6" title="Waiting for your yes" note="Nothing here happens until someone decides."><ApprovalPile list={waiting} /></Panel>}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <Choices label="View" value={view} onChange={setView} options={[{ value: "agents", label: "Agents", count: d.agents.length }, { value: "runs", label: "Runs" }, { value: "week", label: <><CalendarDays className="size-3.5" />Week</> }]} />
              <Button nativeButton={false} render={<Link href="/app/agents/new" />}><Plus />New agent</Button>
            </div>
            {view === "runs" ? <Runs /> : view === "week" ? <Week agents={d.agents} /> : d.agents.length ? <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{d.agents.map((a, i) => <AgentCard key={a.id} a={a} i={i} />)}</ul> : <Empty title="No agents yet" className="glass border-solid">Start with a ready one. It takes a minute.</Empty>}
          </>
        )}
      </Load>
    </>
  );
}
