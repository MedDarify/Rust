"use client";

import { CalendarCheck2, Hand, MessagesSquare, MoonStar } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Bar, BarChart, Cell, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { Contacts } from "@/components/charts/contacts";
import { AXIS, ChartCard, Tip, tip } from "@/components/charts/parts";
import { Blocks, Card, Choices, Empty, Load, PageHead, Stat } from "@/components/shared/bits";
import { ChartContainer } from "@/components/ui/chart";
import type { Hours, Results as ResultsView } from "@/gen/views";
import { change, count, percent, plural } from "@/lib/format";
import { useCountUp, useMe, useParam } from "@/lib/hooks";
import { addDays, ago, minuteText, plainDay, today } from "@/lib/time";
import { api } from "@/store/api";

const PERIODS = ["7", "30", "60"] as const;
export function Results() {
  const [days, setDays] = useParam<(typeof PERIODS)[number]>("days", "30", PERIODS);
  const to = today();
  const from = addDays(to, 1 - Number(days));
  const q = api.useResultsQuery({ from, to });
  return (
    <Blocks>
      <PageHead title="Results" note={`${plainDay(from, { month: "long", day: "numeric" })} to today, next to the ${days} days before.`} action={<Choices label="Period" value={days} onChange={setDays} options={PERIODS.map((d) => ({ value: d, label: `${d} days` }))} />} />
      <Load q={q} rows={3} height="h-56">{(r) => <Inside key={days} r={r} />}</Load>
    </Blocks>
  );
}

const versus = (now: number, before: number) => {
  const c = change(now, before);
  return c === null ? "Nothing to compare with yet" : c === 0 ? "The same as before" : `${Math.abs(c)}% ${c > 0 ? "more" : "fewer"} than before`;
};
function Inside({ r }: { r: ResultsView }) {
  const me = useMe();
  if (!r.now.talks) return <Card><Empty title="No conversations in this time" className="py-16">As soon as somebody calls, chats or writes, it is counted here.</Empty></Card>;
  const { now, before } = r;
  return (
    <>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat kind={{ icon: MessagesSquare, color: "var(--phone)", soft: "var(--phone-soft)" }} label="Conversations" value={now.talks} note={versus(now.talks, before.talks)} />
        <Stat kind={{ icon: CalendarCheck2, color: "var(--email)", soft: "var(--email-soft)" }} label="Visits booked" value={now.visits} note={versus(now.visits, before.visits)} />
        <Stat kind={{ icon: MoonStar, color: "var(--moss)", soft: "var(--moss-soft)" }} label="While you were closed" value={now.closed} note={`${percent(now.closed, now.talks)} of all conversations`} />
        <Stat kind={{ icon: Hand, color: "var(--warn)", soft: "var(--warn-soft)" }} label="Handed to you" value={now.handed} note={versus(now.handed, before.handed)} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Growth r={r} />
        <Alone r={r} />
        <Contacts title="Who contacted you" days={r.days} />
        <Questions r={r} />
        <Clock hours={r.hours} open={me?.shop.hours ?? []} />
        <Street people={now.people} visits={now.visits} />
      </div>
      <p className="text-sm text-soft">Counted by a service of its own from {plural(r.read.messages, "Kafka message")}{r.read.at && `, the last one ${ago(r.read.at)}`}.</p>
    </>
  );
}

type Grow = ResultsView["growth"][number];
const GrowTip = tip<Grow>((d) => <Tip title={plainDay(d.day, { weekday: "long", month: "long", day: "numeric" })} lines={[...(d.now === null ? [] : [{ name: "Now", value: count(d.now), color: "var(--moss)" }]), { name: "Before", value: count(d.before), color: "var(--quiet)" }]} />);
/** All conversations so far, next to the period before. */
function Growth({ r }: { r: ResultsView }) {
  const last = r.growth.findLastIndex((g) => g.now !== null);
  const c = change(r.now.talks, r.before.talks);
  return (
    <ChartCard title={c === null ? "How it grows" : c >= 0 ? `${c}% more conversations` : `${-c}% fewer conversations`} note="All conversations, added up day by day" legend={[{ name: "Now", color: "var(--moss)" }, { name: "Before", color: "var(--quiet)" }]} numbers={{ head: ["Day", "Now", "Before"], rows: r.growth.map((g) => [plainDay(g.day), g.now ?? "", g.before]) }}>
      <ChartContainer config={{}} className="aspect-auto min-h-60 w-full flex-1">
        <LineChart data={r.growth} margin={{ top: 24, right: 40, bottom: 0, left: 8 }} accessibilityLayer>
          <XAxis dataKey="day" {...AXIS} minTickGap={36} tickFormatter={(d: string) => plainDay(d)} />
          <YAxis hide />
          <Tooltip cursor={{ stroke: "var(--line)" }} content={<GrowTip />} />
          <Line dataKey="before" stroke="var(--quiet)" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" dot={false} activeDot={{ r: 4 }} animationDuration={700} />
          <Line
            dataKey="now"
            stroke="var(--moss)"
            strokeWidth={2.5}
            strokeLinecap="round"
            activeDot={{ r: 5 }}
            animationDuration={900}
            dot={({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) => (index === last && cx && cy ? <g key="end"><circle cx={cx} cy={cy} r={5} fill="var(--moss)" stroke="var(--sheet)" strokeWidth={2} /><text x={cx} y={cy - 12} textAnchor="middle" className="fill-[var(--ink)] text-sm font-semibold">{count(r.now.talks)}</text></g> : <g key={index} />)}
          />
        </LineChart>
      </ChartContainer>
    </ChartCard>
  );
}

const TICKS = 41;
/** A half circle of ticks, like the dial of an old lamp timer. */
function Alone({ r: { now, before } }: { r: ResultsView }) {
  const share = 1 - now.handed / now.talks;
  const old = before.talks ? 1 - before.handed / before.talks : null;
  const at = useCountUp(share * 100);
  const still = useReducedMotion();
  return (
    <Card night title="Done without you" note="Conversations that needed nobody of your team">
      <div className="relative mx-auto mt-auto w-full max-w-72">
        <svg viewBox="0 0 200 108" role="img" aria-label={`${percent(now.talks - now.handed, now.talks)} of the conversations were done without you`}>
          {Array.from({ length: TICKS }, (_, i) => {
            const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
            const on = i / (TICKS - 1) <= share;
            const [x, y] = [Math.cos(a), -Math.sin(a)];
            return <motion.line key={i} x1={100 + x * 74} y1={102 + y * 74} x2={100 + x * 94} y2={102 + y * 94} strokeWidth={3} strokeLinecap="round" stroke={on ? "var(--lamp)" : "rgb(255 255 255 / 0.16)"} initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.018, duration: 0.2 }} />;
          })}
        </svg>
        <p className="absolute inset-x-0 bottom-0 text-center"><span className="display figure text-[2.5rem]">{Math.round(at)}%</span></p>
      </div>
      <p className="mt-auto text-center text-sm text-pine-soft">{count(now.talks - now.handed)} of {count(now.talks)}{old !== null && `. It was ${Math.round(old * 100)}% before`}</p>
    </Card>
  );
}

/** What people ask most. */
function Questions({ r }: { r: ResultsView }) {
  const most = Math.max(1, ...r.questions.map((q) => q.n));
  return (
    <Card title="What people ask most">
      {r.questions.length ? <ol className="grid gap-4">{r.questions.slice(0, 6).map((q) => <li key={q.question} className="grid gap-1.5 text-sm"><span className="flex justify-between gap-4"><span className="min-w-0 truncate">{q.question}</span><span className="figure font-medium">{q.n}</span></span><span aria-hidden className="h-1.5 rounded-full bg-well"><motion.span className="block h-full rounded-full bg-moss" initial={{ width: 0 }} animate={{ width: `${(q.n / most) * 100}%` }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }} /></span></li>)}</ol> : <Empty title="No questions yet" />}
    </Card>
  );
}

type Hour = { hour: number; n: number; open: boolean };
const HourTip = tip<Hour>((d) => <Tip title={`${minuteText(d.hour * 60)} to ${minuteText(d.hour * 60 + 60)}`} lines={[{ name: d.open ? "Open" : "Closed", value: plural(d.n, "conversation"), color: d.open ? "var(--quiet)" : "var(--moss)" }]} />);
/** When people get in touch. The hours outside the opening hours of a weekday stand out. */
function Clock({ hours, open }: { hours: number[]; open: Hours }) {
  const day = open.filter((h) => !!h);
  const isOpen = (h: number) => day.filter((d) => d && d.from <= h * 60 && d.to >= h * 60 + 60).length > day.length / 2;
  const data: Hour[] = hours.map((n, hour) => ({ hour, n, open: isOpen(hour) }));
  const late = data.reduce((s, d) => s + (d.open ? 0 : d.n), 0);
  return (
    <ChartCard title="The clock of your customers" note={`${plural(late, "conversation")} at hours when the shop is usually closed`} legend={[{ name: "Closed", color: "var(--moss)" }, { name: "Open", color: "var(--quiet)" }]} numbers={{ head: ["Hour", "Conversations"], rows: data.map((d) => [minuteText(d.hour * 60), d.n]) }}>
      <ChartContainer config={{}} className="aspect-auto min-h-52 w-full flex-1">
        <BarChart data={data} barCategoryGap="22%" margin={{ top: 8, right: 0, bottom: 0, left: 0 }} accessibilityLayer>
          <XAxis dataKey="hour" {...AXIS} interval={2} tickFormatter={(h: number) => minuteText(h * 60)} />
          <YAxis hide />
          <Tooltip cursor={{ fill: "var(--panel)" }} content={<HourTip />} />
          <Bar dataKey="n" radius={[4, 4, 0, 0]} minPointSize={2} animationDuration={500}>{data.map((d) => <Cell key={d.hour} fill={d.open ? "var(--quiet)" : "var(--moss)"} />)}</Bar>
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
}

const HOUSES = 20;
/** Twenty houses. A light is on in each one that booked a visit. */
function Street({ people, visits }: { people: number; visits: number }) {
  const lit = people ? Math.min(HOUSES, Math.round((visits / people) * HOUSES)) : 0;
  const still = useReducedMotion();
  return (
    <Card title="From hello to a visit" note={`${plural(people, "person", "people")}, ${plural(visits, "visit")}`}>
      <ul aria-hidden className="my-auto grid grid-cols-5 gap-2">
        {Array.from({ length: HOUSES }, (_, i) => (
          <li key={i}><svg viewBox="0 0 40 34" className="w-full"><path d="M4 15 20 3l16 12v17a1.5 1.5 0 0 1-1.500 1.500h-29A1.500 1.500 0 0 1 4 32z" className="fill-well" /><motion.g initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + i * 0.05 }}><rect x="11" y="17" width="7" height="7" rx="1" fill={i < lit ? "var(--lamp)" : "var(--quiet)"} /><rect x="22" y="17" width="7" height="7" rx="1" fill={i < lit ? "var(--lamp)" : "var(--quiet)"} /></motion.g></svg></li>
        ))}
      </ul>
      <p className="text-sm">Of {HOUSES} people who contact you, <span className="font-semibold">{lit} book a visit</span>.</p>
    </Card>
  );
}
