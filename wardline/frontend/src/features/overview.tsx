"use client";

import { ArrowRight, Banknote, CalendarX2, CircleCheck, Clock3, ShieldCheck, Stethoscope } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { BedGauge } from "@/components/charts/bed-gauge";
import { WaitBars } from "@/components/charts/charts";
import { FlowRiver, StageTimes } from "@/components/charts/flow-river";
import { AgentMark, Change, Choices, Empty, Figure, Figures, Load, Panel, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { count, percent, plural, usdShort } from "@/lib/format";
import { AGENTS } from "@/lib/names";
import { ago, clock } from "@/lib/time";
import type { Overview } from "@/lib/types";
import { useStoreState } from "@/store";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";

export function OverviewPage() {
  const location = useStoreState((s) => s.ui.location);
  const { data: lists } = api.useListsQuery();
  // A location can be gone since the last visit.
  const place = lists?.locations.find((l) => l.id === location);
  const q = api.useOverviewQuery(place?.id ?? "", { ...POLL, skip: !lists });
  return (
    <>
      <h1 className="sr-only">Overview</h1>
      <Load q={q} rows={4}>{(o) => <Board o={o} place={place?.name} />}</Load>
    </>
  );
}

function Board({ o, place }: { o: Overview; place?: string }) {
  const points = o.noShow.before === null ? null : Math.round((o.noShow.rate - o.noShow.before) * 10) / 10;
  return (
    <div className="grid gap-4 lg:gap-5">
      <Figures className={cn(!o.money && "xl:grid-cols-2")}>
        {o.money && <Figure label="Collected today" icon={Banknote} value={usdShort(o.money.today)} href="/app/billing"><Change value={o.money.change} /></Figure>}
        {o.money && <Figure label="Open claims" icon={ShieldCheck} value={count(o.money.open.count)} href="/app/billing?show=open">{usdShort(o.money.open.cents)}</Figure>}
        <Figure label="Doctors free now" icon={Stethoscope} value={`${o.doctors.free} of ${o.doctors.today}`}>{o.doctors.busy} in visits</Figure>
        <Figure label="No-shows, 30 days" icon={CalendarX2} value={`${o.noShow.rate}%`}><Change value={points} unit=" pts" good="down" /></Figure>
      </Figures>
      <div className="grid gap-4 md:grid-cols-2 lg:gap-5 xl:grid-cols-3">
        {o.beds ? <Beds beds={o.beds} /> : <Doctors o={o} />}
        <Today o={o} place={place} />
        <Next o={o} />
      </div>
      <div className="grid gap-4 lg:gap-5 xl:grid-cols-3">
        <Flow o={o} />
        <Waits o={o} />
      </div>
    </div>
  );
}

function Beds({ beds }: { beds: NonNullable<Overview["beds"]> }) {
  if (!beds.total) return <Panel title="Beds"><Empty title="No beds here">This location has no wards. Pick another one at the top.</Empty></Panel>;
  const share = percent(beds.taken, beds.total);
  const fullest = [...beds.wards].sort((a, b) => b.taken / b.total - a.taken / a.total).slice(0, 3);
  return (
    <Panel title="Bed occupancy" note="All wards" action={<Tag tone="good">Live</Tag>}>
      <BedGauge value={share} label={`${share}% of the beds are taken, ${beds.taken} of ${beds.total}`}>
        <p className="text-xs text-soft">Taken now</p>
        <p className="numeral text-4xl leading-11">{share}%</p>
        <p className="mt-1 text-xs text-soft">{beds.taken} of {beds.total} beds</p>
      </BedGauge>
      <ul className="mt-1 grid grid-cols-3 gap-2">
        {fullest.map((w) => (
          <li key={w.id} className="relative min-w-0 rounded-xl bg-muted p-2.5">
            <Link href="/app/flow?tab=beds" className="ring-focus block truncate rounded-md text-xs text-soft after:absolute after:inset-0">{w.name}</Link>
            <p className="figure text-sm font-semibold">{Math.round(percent(w.taken, w.total))}% full</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** For roles that do not see beds. */
function Doctors({ o }: { o: Overview }) {
  const share = percent(o.doctors.busy, o.doctors.today);
  return (
    <Panel title="Doctors in visits" note="Of the doctors with a clinic today" action={<Tag tone="good">Live</Tag>}>
      <BedGauge value={share} label={`${o.doctors.busy} of ${o.doctors.today} doctors are in a visit`}>
        <p className="text-xs text-soft">In a visit</p>
        <p className="numeral text-4xl leading-11">{o.doctors.busy}</p>
        <p className="mt-1 text-xs text-soft">{o.doctors.free} free</p>
      </BedGauge>
    </Panel>
  );
}

/** Three tall columns: black is finished, green is in the building, white is still to come. */
function Today({ o, place }: { o: Overview; place?: string }) {
  const v = o.visits;
  const inside = v.waiting + v.inside;
  const columns = [
    { name: "Done", n: v.done, icon: CircleCheck, look: "bg-bar text-white dark:bg-[#3c4643]" },
    { name: "Inside", n: inside, icon: Stethoscope, look: "glow text-white" },
    { name: "To come", n: v.coming, icon: Clock3, look: "bg-sheet text-ink ring-1 ring-line ring-inset" },
  ];
  const most = Math.max(1, ...columns.map((c) => c.n));
  return (
    <Panel title="Today’s visits" note={`${count(v.booked)} booked, ${clock(o.at)} now`} action={<Tag>{place ?? "All locations"}</Tag>} className="flex flex-col">
      <dl className="grid min-h-60 flex-1 grid-cols-3 gap-2.5">
        {columns.map((c) => (
          <div key={c.name} className="flex flex-col rounded-xl bg-well p-1.5">
            <span aria-hidden className="mx-auto mt-1.5 mb-2 grid size-8 shrink-0 place-items-center rounded-full bg-sheet"><c.icon className="size-4" /></span>
            <div className="flex flex-1 flex-col justify-end">
              <div className={cn("flex min-h-15 flex-col items-center justify-end rounded-[10px] pb-2.5 text-center transition-[height] duration-700", c.look)} style={{ height: `${34 + (c.n / most) * 66}%` }}>
                <dd className="numeral text-xl leading-6">{count(c.n)}</dd>
                <dt className="text-xs">{c.name}</dt>
              </div>
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-4 flex items-center justify-between gap-3 text-xs text-soft"><span>{v.cancelled + v.missed ? `${v.cancelled} cancelled, ${v.missed} did not come` : "Nobody cancelled or missed a visit"}</span><Link href="/app/schedule" className="ring-focus shrink-0 rounded-full font-medium text-ink underline decoration-quiet underline-offset-4 hover:decoration-ink">Open the schedule</Link></p>
    </Panel>
  );
}

function Next({ o }: { o: Overview }) {
  const s = o.suggestion;
  return (
    <Panel className="flex flex-col md:max-xl:col-span-2" title={s ? undefined : "Suggestions"}>
      {s ? (
        <>
          <div className="flex items-start gap-3">
            <AgentMark kind={s.agent} className="size-11" />
            <div className="min-w-0 pt-0.5"><p className="text-sm font-semibold">{AGENTS[s.agent].name} agent</p><p className="text-xs text-soft">{s.decideBy ? `Decide ${ago(s.decideBy).startsWith("in") ? ago(s.decideBy) : "now"}` : "No deadline"}</p></div>
          </div>
          <h2 className="wide mt-5 text-xl leading-7 font-semibold">{s.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-soft">{s.summary}</p>
          <p className="mt-2 text-sm text-soft">{s.mine ? "Nothing happens until you approve it." : "Someone with the right role decides on this one."}</p>
          {o.after.length > 0 && <ul className="mt-5 grid gap-1.5 rounded-xl bg-muted p-1.5">{o.after.map((a) => <li key={a.id}><Link href={`/app/agents/${a.id}`} className="ring-focus flex items-center gap-2.5 rounded-lg p-1.5 text-sm font-medium hover:bg-well"><AgentMark kind={a.agent} className="size-7 [&_svg]:size-3.5" /><span className="truncate">{a.title}</span></Link></li>)}</ul>}
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
            <Button size="lg" nativeButton={false} render={<Link href={`/app/agents/${s.id}`} />}>{s.mine ? "Review" : "Look at it"}</Button>
            {o.suggestions > 1 && <Button variant="ghost" size="lg" nativeButton={false} render={<Link href="/app/agents" />}>{plural(o.suggestions - 1, "more", "more")}<ArrowRight /></Button>}
          </div>
        </>
      ) : <Empty title="Nothing to decide" className="flex-1 content-center">The agents look again every few minutes. A suggestion shows up here when they find something.</Empty>}
    </Panel>
  );
}

function Flow({ o }: { o: Overview }) {
  const [view, setView] = useState<"people" | "time">("people");
  return (
    <Panel title="Patient flow" note="The last 30 days" className="xl:col-span-2" action={<Choices label="Show" value={view} onChange={setView} options={[{ value: "people", label: "People" }, { value: "time", label: "Time" }]} />}>
      {o.flow.booked ? view === "people" ? <FlowRiver flow={o.flow} /> : <StageTimes flow={o.flow} /> : <Empty title="No visits yet">Book the first visit and the flow starts here.</Empty>}
    </Panel>
  );
}

function Waits({ o }: { o: Overview }) {
  const { average, hours } = o.waits;
  const usual = o.flow.waitMin;
  const more = average !== null && usual !== null ? Math.round(average - usual) : 0;
  return (
    <Panel title="Waiting time" note="From check-in to the doctor, today">
      {average === null ? <Empty title="Nobody has waited yet">The first check-in of the day starts this chart.</Empty> : (
        <>
          <p className="flex items-baseline gap-2"><span className="numeral text-3xl">{Math.round(average)} min</span><span className="text-xs text-soft">{more === 0 ? "as usual" : `${Math.abs(more)} min ${more > 0 ? "more" : "less"} than usual`}</span></p>
          <WaitBars hours={hours} />
        </>
      )}
    </Panel>
  );
}
