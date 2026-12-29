"use client";

import { ChevronRight, ExternalLink, Inbox, MailWarning, PhoneIncoming } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "cn";
import { Card, Empty, Load, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import type { ActivityView, Scenes as ScenesView } from "@/gen/views";
import { count, plural } from "@/lib/format";
import { useParam } from "@/lib/hooks";
import { clock } from "@/lib/time";
import { show, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";

const SERVICES = { api: { name: "api", does: "Web, people, calendar" }, helpers: { name: "helpers", does: "Think about answers" }, courier: { name: "courier", does: "Texts and emails" }, results: { name: "results", does: "Counts everything" } };
type Service = keyof typeof SERVICES;
/** Who writes a topic, and who reads it. */
const TOPICS: { id: string; about: string; from: Service; to: Service[] }[] = [
  { id: "inbox.messages", about: "What people say", from: "api", to: ["helpers"] },
  { id: "helper.replies", about: "What a helper answers", from: "helpers", to: ["api"] },
  { id: "team.knowledge", about: "What helpers may say", from: "api", to: ["helpers"] },
  { id: "courier.orders", about: "What should go out", from: "api", to: ["courier"] },
  { id: "courier.reports", about: "What became of it", from: "courier", to: ["api"] },
  { id: "desk.events", about: "What happened in the shop", from: "api", to: ["courier", "results"] },
  { id: "results.ask", about: "A question for numbers", from: "api", to: ["results"] },
];
const FRESH = 12_000;

export function Scenes() {
  const [topic, setTopic] = useParam<string>("topic", "ALL", ["ALL", ...TOPICS.map((t) => t.id), "dead.letters"]);
  const q = api.useScenesQuery({ topic });
  const all = api.useScenesQuery({}).data;
  const live = useStoreState((s) => s.ui.live);
  const dispatch = useStoreDispatch();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(t);
  }, []);
  const busy = new Set(all?.activity.filter((a) => now - Date.parse(a.at) < FRESH).map((a) => a.topic));
  return (
    <>
      <Card title="Every message, live" note="Four services talk to each other over Kafka. A line lights up when a message runs along it." action={<Button size="sm" onClick={() => dispatch(show("practice"))}><PhoneIncoming />Let one call</Button>}>
        <Wires busy={busy} data={all} pick={(t) => setTopic(topic === t ? "ALL" : t)} picked={topic} />
      </Card>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title={topic === "ALL" ? "The last messages" : topic} note={live ? "New ones appear on their own" : "Not connected right now"} action={topic !== "ALL" && <Button variant="soft" size="sm" onClick={() => setTopic("ALL")}>Show all topics</Button>}>
          <Load q={q} rows={2}>{(d) => (d.activity.length ? <ul className="grid grid-cols-1"><AnimatePresence initial={false}>{d.activity.slice(0, 13).map((a) => <Message key={a.id} message={a} />)}</AnimatePresence></ul> : <Empty icon={Inbox} title="No messages here yet">Let a pretend customer call, and watch.</Empty>)}</Load>
        </Card>
        <div className="grid content-start gap-4">
          <Card title="How far is everybody?" note="Written and read messages per reader">
            <Load q={{ data: all, refetch: () => undefined }} rows={2}>
              {(d) => <ul className="grid">{d.lag.map((l) => { const behind = Math.max(0, l.written - l.read); return <li key={l.group + l.topic} className="flex items-center gap-2.5 border-b py-2 text-sm first:pt-0 last:border-0 last:pb-0"><span className="min-w-0 flex-1"><span className="font-medium">{l.group}</span><span className="block truncate text-xs text-soft">{l.topic}</span></span><span className="figure text-right text-xs text-soft">{count(l.read)} of {count(l.written)}</span><Tag tone={behind ? "warn" : "good"}>{behind ? `${count(behind)} behind` : "Up to date"}</Tag></li>; })}</ul>}
            </Load>
          </Card>
          <Card night={!all?.dead} className={all?.dead ? "bg-warn-soft" : ""}>
            <div className="flex items-center gap-2.5"><span aria-hidden className={cn("grid size-9 place-items-center rounded-lg", all?.dead ? "bg-sheet text-warn" : "bg-pine-lift")}><MailWarning className="size-[1.125rem]" /></span><div><h2 className="font-semibold">{all?.dead ? plural(all.dead, "message") : "No message"} in dead.letters</h2><p className={cn("text-sm", all?.dead ? "text-soft" : "text-pine-soft")}>After three tries a message lands there, so it can’t block the others.</p></div></div>
          </Card>
          <Card title="Look deeper" note="Only on the computer that runs Porchlight">
            <ul className="grid gap-2 text-sm">{[["Swagger, all requests", "http://localhost:4900/api/docs"], ["Jaeger, one message through all services", "http://localhost:16690"], ["Kafka UI, topics and groups", "http://localhost:8092"]].map(([name, href]) => <li key={href}><a href={href} target="_blank" rel="noreferrer" className="ring-focus flex items-center justify-between gap-2 rounded-lg bg-panel p-2.5 font-medium hover:bg-well">{name}<ExternalLink aria-hidden className="size-4 shrink-0 text-soft" /></a></li>)}</ul>
          </Card>
        </div>
      </div>
    </>
  );
}

function Message({ message: m }: { message: ActivityView }) {
  const [open, setOpen] = useState(false);
  const data = m.data as { name?: string; text?: string; title?: string; question?: string } | null;
  const says = [data?.name, data?.text ?? data?.title ?? data?.question].filter((x) => typeof x === "string" && x).join(": ");
  return (
    <motion.li layout="position" initial={{ opacity: 0, backgroundColor: "color-mix(in oklab, var(--lamp) 40%, transparent)" }} animate={{ opacity: 1, backgroundColor: "color-mix(in oklab, var(--lamp) 0%, transparent)" }} transition={{ duration: 1.2 }} className="border-b last:border-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="ring-focus flex w-full items-center gap-2.5 rounded-lg py-2.5 text-left text-sm">
        <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-soft transition-transform", open && "rotate-90")} />
        <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2"><span className="font-medium">{m.type}</span><span className="text-xs text-soft">{m.topic}</span></span><span className="block truncate text-soft">{says || `Key ${m.key || "none"}`}</span></span>
        <span className="figure shrink-0 text-right text-xs text-soft">{clock(m.at)}<span className="block">from {m.from || "somebody"}</span></span>
      </button>
      {open && <div className="mb-2.5 grid gap-2 rounded-xl bg-panel p-3 text-xs"><p className="figure text-soft">Partition {m.partition}, offset {m.offset}, key {m.key || "none"}{m.ms > 0 && `, ${m.ms} ms on the way`}</p><pre className="quiet-scroll max-h-72 overflow-auto font-mono whitespace-pre-wrap">{m.data === null ? "Empty: Kafka forgets everything with this key" : JSON.stringify(m.data, null, 2)}</pre></div>}
    </motion.li>
  );
}

type Wire = { id: string; d: string; on: boolean; back: boolean; x: [number, number] };
/**
 * After "Animated Beam" by Magic UI (https://21st.dev/@dillionverma/components/animated-beam): a light runs along each line.
 * Here one picture draws all lines, and only the topics with new messages have a light.
 */
function Wires({ busy, data, pick, picked }: { busy: Set<string>; data?: ScenesView; pick: (topic: string) => void; picked: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<Wire[]>([]);
  const [size, setSize] = useState([0, 0]);
  const id = useId();
  const still = useReducedMotion();
  const lit = [...busy].sort().join();
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = new Set(lit.split(","));
    const draw = () => {
      const base = el.getBoundingClientRect();
      const at = (name: string) => el.querySelector(`[data-node="${name}"]`)?.getBoundingClientRect();
      const out: Wire[] = [];
      for (const t of TOPICS) {
        const mid = at(t.id);
        if (!mid) continue;
        for (const [who, writes] of [[t.from, true], ...t.to.map((x) => [x, false] as const)] as [Service, boolean][]) {
          const end = at(who);
          if (!end) continue;
          const left = who === "api";
          const [x1, x2] = left ? [end.right, mid.left] : [mid.right, end.left];
          if (x2 <= x1) continue;
          const [y1, y2] = left ? [end.top + end.height / 2, mid.top + mid.height / 2] : [mid.top + mid.height / 2, end.top + end.height / 2];
          const [a, b, c, d] = [x1 - base.left, y1 - base.top, x2 - base.left, y2 - base.top];
          // The light runs to the right when a message leaves the api, and to the left when it comes back.
          out.push({ id: `${t.id}-${who}`, d: `M ${a} ${b} C ${(a + c) / 2} ${b}, ${(a + c) / 2} ${d}, ${c} ${d}`, on: on.has(t.id), back: left !== writes, x: [a, c] });
        }
      }
      setWires(out);
      setSize([base.width, base.height]);
    };
    draw();
    const size = new ResizeObserver(draw);
    size.observe(el);
    return () => size.disconnect();
  }, [lit]);
  const node = (s: Service, className?: string) => <div data-node={s} className={cn("relative rounded-xl border bg-sheet p-3 text-center", className)}><p className="font-semibold">{SERVICES[s].name}</p><p className="text-xs text-soft max-md:hidden">{SERVICES[s].does}</p></div>;
  const written = (t: string) => data?.lag.find((l) => l.topic === t)?.written;
  return (
    <div ref={box} className="relative grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-x-[12%] rounded-xl bg-panel p-4 max-sm:gap-x-[8%] max-sm:p-2">
      <svg aria-hidden width={size[0]} height={size[1]} className="pointer-events-none absolute inset-0">
        {wires.map((w) => <path key={w.id} d={w.d} fill="none" stroke="var(--quiet)" strokeWidth={1.5} />)}
        {!still && wires.filter((w) => w.on).map((w) => {
          const [a, b] = w.x;
          const long = (b - a) * 0.6;
          const [from, to] = w.back ? [b, a - long] : [a - long, b];
          return (
            <g key={w.id}>
              <path d={w.d} fill="none" stroke={`url(#${id}${w.id})`} strokeWidth={3} strokeLinecap="round" />
              <motion.linearGradient id={id + w.id} gradientUnits="userSpaceOnUse" y1={0} y2={0} initial={{ x1: from, x2: from + long }} animate={{ x1: to, x2: to + long }} transition={{ duration: 1.5, repeat: Infinity, ease: [0.16, 1, 0.3, 1], repeatDelay: 0.3 }}>
                <stop stopColor="var(--moss)" stopOpacity="0" /><stop offset="50%" stopColor="var(--moss)" /><stop offset="100%" stopColor="var(--lamp)" stopOpacity="0" />
              </motion.linearGradient>
            </g>
          );
        })}
      </svg>
      {node("api")}
      <ul className="relative grid gap-2">{TOPICS.map((t) => <li key={t.id}><button type="button" data-node={t.id} aria-pressed={picked === t.id} onClick={() => pick(t.id)} className={cn("ring-focus flex w-full items-center justify-between gap-2 rounded-lg border bg-sheet px-3 py-2 text-left text-sm transition-colors max-sm:px-2", busy.has(t.id) && "border-moss", picked === t.id && "bg-moss-soft")}><span className="min-w-0"><span className="block truncate font-medium max-sm:text-xs">{t.id}</span><span className="block truncate text-xs text-soft max-md:hidden">{t.about}</span></span>{!!written(t.id) && <span className="figure text-xs text-soft max-md:hidden">{count(written(t.id) ?? 0)}</span>}</button></li>)}</ul>
      <div className="grid h-full content-around gap-4">{node("helpers")}{node("courier")}{node("results")}</div>
    </div>
  );
}
