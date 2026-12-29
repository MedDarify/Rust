"use client";

import { Check, Download } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "cn";
import { AXIS, ChartPanel, GRID, Legend, Tip, tip } from "@/components/charts/parts";
import { Choices, KindMark, Load, Meter, PageHead, Panel, Stat, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { Button } from "@/components/ui/button";
import type { PlanView, UsageDay, UsageRow, UsageView } from "@/gen/views";
import { act } from "@/lib/act";
import { bytes, change, count, plural, short } from "@/lib/format";
import { useAdmin, useMe, useParam } from "@/lib/hooks";
import { USAGE, USAGE_KINDS } from "@/lib/names";
import { plainDay, shortDate } from "@/lib/time";
import { api } from "@/store/api";
import { useModels } from "./chat/composer";

const total = (d: UsageDay) => USAGE_KINDS.reduce((n, k) => n + d[k], 0);
const DayTip = tip<UsageDay>((d) => <Tip title={plainDay(d.day, { weekday: "short", month: "short", day: "numeric" })} lines={[...USAGE_KINDS.filter((k) => d[k]).map((k) => ({ name: USAGE[k].name, value: count(d[k]), color: USAGE[k].color })), { name: "Together", value: count(total(d)) }]} />);

function Days({ u }: { u: UsageView }) {
  const sums = Object.fromEntries(USAGE_KINDS.map((k) => [k, u.days.reduce((n, d) => n + d[k], 0)]));
  return (
    <ChartPanel title="Credits by day" note="Everyone in the workspace together" numbers={{ head: ["Day", ...USAGE_KINDS.map((k) => USAGE[k].name), "Together"], rows: u.days.map((d) => [plainDay(d.day), ...USAGE_KINDS.map((k) => count(d[k])), count(total(d))]) }}>
      <Legend className="mb-3" items={USAGE_KINDS.map((k) => ({ name: USAGE[k].name, color: USAGE[k].color, value: count(sums[k]) }))} />
      <div className="h-64">
        <ResponsiveContainer>
          <BarChart data={u.days} margin={{ left: -12, right: 0, top: 4 }} barCategoryGap={u.days.length > 40 ? 1 : "22%"}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="day" {...AXIS} tickFormatter={(d: string) => plainDay(d)} minTickGap={28} />
            <YAxis {...AXIS} width={52} tickFormatter={short} />
            <Tooltip content={DayTip} cursor={{ fill: "var(--panel)" }} />
            {USAGE_KINDS.map((k, i) => <Bar key={k} dataKey={k} name={USAGE[k].name} stackId="a" fill={USAGE[k].color} stroke="var(--sheet)" strokeWidth={u.days.length > 40 ? 0 : 1} maxBarSize={30} animationDuration={600} animationBegin={i * 80} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartPanel>
  );
}
/** Names with a bar behind the number. One colour, because only the length matters. */
function Bars({ rows, of }: { rows: UsageRow[]; of: string }) {
  const most = Math.max(1, ...rows.map((r) => r.credits));
  return (
    <ul className="grid gap-3">
      {rows.map((r, i) => (
        <li key={r.name} className="text-sm">
          <span className="flex justify-between gap-3"><span className="truncate">{r.name}</span><span className="figure shrink-0 font-medium">{count(r.credits)}<span className="ml-2 font-normal text-soft">{plural(r.count, of)}</span></span></span>
          <span className="mt-1.5 block h-2 rounded-full bg-well"><motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: i * 0.06, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} style={{ width: `${(r.credits / most) * 100}%` }} className="block h-full origin-left rounded-full bg-[var(--c1)]" /></span>
        </li>
      ))}
    </ul>
  );
}

function Limit({ name, used, limit, show, note }: { name: string; used: number; limit: number; show: (n: number) => string; note?: string }) {
  return <li className="text-sm"><span className="flex justify-between gap-3"><span>{name}</span><span className="figure text-soft"><span className="font-medium text-ink">{show(used)}</span> of {show(limit)}</span></span><Meter label={name} value={used} of={limit} className="mt-2" />{note && <span className="mt-1.5 block text-xs text-soft">{note}</span>}</li>;
}

function Plans() {
  const { data = [] } = api.usePlansQuery();
  const me = useMe();
  const admin = useAdmin();
  const [wish, setWish] = useState<PlanView>();
  const [change, { isLoading }] = api.useChangeWorkspaceMutation();
  return (
    <section id="plans" className="mt-10">
      <h2 className="text-xl font-medium tracking-tight">Plans</h2>
      <p className="mt-1 mb-5 text-sm text-soft">A plan is a set of limits, so a month never costs more than you want. Nobody pays inside this app.{!admin && " An admin can change it."}</p>
      <ul className="grid gap-3 md:grid-cols-3">
        {data.map((p, i) => {
          const on = me?.workspace.plan === p.id;
          return (
            <motion.li key={p.id} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, type: "spring", stiffness: 260, damping: 26 }} className={cn("flex flex-col rounded-3xl p-6", on ? "bg-brand text-brand-on shadow-[var(--glass-shade)]" : "glass")}>
              <h3 className="display text-2xl">{p.name}</h3><p className={cn("mt-1 text-sm", on ? "opacity-80" : "text-soft")}>{p.about}</p>
              <ul className="mt-6 mb-7 grid gap-2.5 text-sm">{p.points.map((x) => <li key={x} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0" aria-hidden />{x}</li>)}</ul>
              {on ? <span className="mt-auto flex h-9 items-center text-sm font-medium">This is your plan</span> : <Button variant="outline" className="mt-auto" disabled={!admin} onClick={() => setWish(p)}>Change to {p.name}</Button>}
            </motion.li>
          );
        })}
      </ul>
      <Confirm calm open={!!wish} onClose={() => setWish(undefined)} title={`Change to ${wish?.name ?? "this plan"}?`} action="Change the plan" busy={isLoading} onConfirm={async () => {
        if (wish && (await act(change({ plan: wish.id }), `The workspace is on ${wish.name}`))) setWish(undefined);
      }}>The new limits count from now on, for everyone. Nothing is deleted, also when you are over a limit.</Confirm>
    </section>
  );
}

export function Usage() {
  const [days, setDays] = useParam<"7" | "30" | "90">("days", "30", ["7", "30", "90"]);
  const q = api.useUsageQuery(Number(days));
  const { nameOf } = useModels();
  return (
    <>
      <PageHead title="Usage" note="One credit is a tenth of a cent of model time. The built-in engine takes one credit for an answer." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><Choices label="Time" value={days} onChange={setDays} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} /><Button variant="outline" nativeButton={false} render={<a href={`/api/usage/export?days=${days}`} download />}><Download />Save as CSV</Button></div>
      <Load q={q}>
        {(u) => {
          const more = change(u.total, u.before);
          return (
            <div className="grid gap-4">
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label={`Credits in ${days} days`} value={u.total} show={(n) => count(n)}>{more !== null && `${more >= 0 ? "+" : "−"}${Math.abs(more)}% against the ${days} days before`}</Stat>
                {(["CHAT", "AGENT", "IMAGE"] as const).map((k) => <Stat key={k} label={{ CHAT: "Answers", AGENT: "Agent runs", IMAGE: "Pictures drawn" }[k]} value={u.counts[k].now} show={(n) => count(n)}>{count(u.counts[k].before)} before</Stat>)}
              </dl>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
                <Days u={u} />
                <Panel title="This month">
                  <ul className="grid gap-5">
                    <Limit name="Credits" used={u.month.used} limit={u.month.limit} show={(n) => count(n)} note={`At this speed about ${count(u.month.guess)} by the end. New ones on ${shortDate(u.month.resetsAt)}.`} />
                    <Limit name="Files" used={u.storage.used} limit={u.storage.limit} show={bytes} />
                    <Limit name="Agents" used={u.agents.used} limit={u.agents.limit} show={(n) => count(n)} />
                  </ul>
                </Panel>
              </div>
              <div className="grid gap-4 lg:grid-cols-3">
                <Panel title="By model"><Bars rows={u.models.map((m) => ({ ...m, name: nameOf(m.name) }))} of="use" /></Panel>
                <Panel title="By person"><Bars rows={u.people} of="use" /></Panel>
                <Panel title="What used the most">
                  <ul className="-mx-2">{u.top.map((t) => <li key={t.href}><Link href={t.href} className="ring-focus flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-panel"><KindMark icon={USAGE[t.kind].icon} color={USAGE[t.kind].color} className="size-8" /><span className="min-w-0 flex-1 text-sm"><span className="block truncate">{t.name}</span><span className="block text-xs text-soft">{plural(t.count, USAGE[t.kind].of)}</span></span><Tag className="figure">{count(t.credits)}</Tag></Link></li>)}</ul>
                </Panel>
              </div>
            </div>
          );
        }}
      </Load>
      <Plans />
    </>
  );
}
