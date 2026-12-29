"use client";

import { CalendarCheck2, CalendarPlus, CheckCheck, CircleHelp, Clock4, PhoneCall, UsersRound } from "lucide-react";
import Link from "next/link";
import { Contacts } from "@/components/charts/contacts";
import { Blocks, Card, ChannelTag, Dot, Empty, KindMark, Load, Open, PageHead, Stat, Tag } from "@/components/shared/bits";
import { Face, Faces } from "@/components/shared/face";
import { Button } from "@/components/ui/button";
import type { AnswerView, Home as HomeView, PersonLine, VisitView } from "@/gen/views";
import { compare, firstName, plural, wants } from "@/lib/format";
import { useMe, useNow } from "@/lib/hooks";
import { HELPERS, VISITS } from "@/lib/names";
import { ago, clock, dayLong, greeting, hourOf, today, waited } from "@/lib/time";
import { show, useStoreDispatch } from "@/store";
import { api } from "@/store/api";
import { CallBack } from "./callback";

export function Home() {
  const me = useMe();
  const now = useNow();
  const q = api.useHomeQuery();
  if (!me) return null;
  const h = q.data;
  return (
    <Blocks>
      <PageHead
        title={`${greeting(hourOf(now || Date.now()))}, ${firstName(me.user.name)}`}
        note={h ? `${dayLong(now || Date.now())}. Your AI team talked to ${plural(h.talked.n, "person", "people")} today${h.waiting.n ? `, and ${h.waiting.n === 1 ? "one waits" : `${h.waiting.n} wait`} for you` : ""}.` : dayLong(now || Date.now())}
      />
      <Load q={q} rows={4} height="h-36">{(d) => <Inside home={d} now={now} />}</Load>
    </Blocks>
  );
}

function Inside({ home: h, now }: { home: HomeView; now: number }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat kind={{ icon: UsersRound, color: "var(--phone)", soft: "var(--phone-soft)" }} label="People talked to" value={h.talked.n} note={compare(h.talked.n, h.talked.before, "yesterday")} href="/app/conversations" />
        <Stat kind={{ icon: PhoneCall, color: "var(--moss)", soft: "var(--moss-soft)" }} label="Calls answered" value={h.calls.n} note={h.calls.handed ? `${h.calls.handed} handed to you` : "None had to wait"} href="/app/conversations?channel=PHONE" />
        <Stat kind={{ icon: CalendarCheck2, color: "var(--email)", soft: "var(--email-soft)" }} label="Visits coming up" value={h.booked.n} note={h.booked.tomorrow ? `${h.booked.tomorrow} of them tomorrow` : "None of them tomorrow"} href="/app/calendar" />
        <Stat kind={{ icon: Clock4, color: "var(--warn)", soft: "var(--warn-soft)" }} label="Waiting for you" value={h.waiting.n} note={h.waiting.since ? `Longest wait is ${waited(h.waiting.since, now || undefined)}` : "Nobody waits"} href="/app/people?show=WAITING" />
      </div>
      {h.answers.length > 0 && <AnswersBand answers={h.answers} />}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Needs people={h.needs} n={h.waiting.n} />
        <Today visits={h.visits} />
        <Contacts title="People who contacted you" days={h.week} />
        <Team />
      </div>
    </>
  );
}

/** Says that new answers wait for a yes. */
export function AnswersBand({ answers }: { answers: AnswerView[] }) {
  const askers = answers.flatMap((a) => a.askers);
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl bg-warn-soft p-4">
      <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-sheet text-warn"><CircleHelp className="size-[1.125rem]" /></span>
      <div className="min-w-0 flex-1 basis-56"><h2 className="font-semibold">{plural(answers.length, "answer needs", "answers need")} your OK</h2><p className="mt-0.5 text-sm text-soft">Customers asked something new. Your AI says nothing about it until you approve the words.</p></div>
      <Faces faces={askers.map((a) => a.face)} className="[&>*]:ring-warn-soft" />
      <Button nativeButton={false} render={<Link href="/app/team/answers" />}><CheckCheck />Check {answers.length === 1 ? "it" : "them"}</Button>
    </section>
  );
}

function Needs({ people, n }: { people: PersonLine[]; n: number }) {
  return (
    <Card title={<>Needs you {n > 0 && <Tag tone="warn" className="ml-1.5">{plural(n, "person", "people")}</Tag>}</>} action={<Open href="/app/people?show=WAITING">See everyone</Open>}>
      {people.length ? (
        <ul className="grid">
          {people.slice(0, 4).map((p) => (
            <li key={p.id} className="flex items-center gap-2.5 border-b py-2.5 first:pt-0 last:border-0 last:pb-0">
              <Link href={`/app/people/${p.id}`} className="ring-focus flex min-w-0 flex-1 items-center gap-2.5 rounded-lg">
                <Face face={p.face} className="size-10" />
                <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-medium">{p.name}</span>{p.channel && <ChannelTag channel={p.channel} />}{p.waitingSince && <span className="text-xs text-soft">{ago(p.waitingSince)}</span>}</span><span className="mt-0.5 block truncate text-sm text-soft">{wants(p.want) || p.step}</span></span>
              </Link>
              <CallBack person={p} size="sm" className="max-sm:px-2.5" />
            </li>
          ))}
        </ul>
      ) : <Empty icon={CheckCheck} title="Nobody waits for you">Your AI team tells you here when somebody wants to talk to a person.</Empty>}
    </Card>
  );
}

function Today({ visits }: { visits: VisitView[] }) {
  const dispatch = useStoreDispatch();
  const open = visits.filter((v) => v.state !== "CANCELLED");
  // What is over makes room for what comes next.
  const next = open.findIndex((v) => v.state !== "DONE");
  const from = next < 0 ? Math.max(0, open.length - 4) : Math.max(0, Math.min(next, open.length - 4));
  return (
    <Card title="Visits today" action={<Open href="/app/calendar">Calendar</Open>}>
      {open.length ? (
        <ul className="grid">
          {open.slice(from, from + 4).map((v) => {
            const [time, half] = clock(v.start).split(" ");
            return (
              <li key={v.id} className="border-b py-2.5 first:pt-0 last:border-0 last:pb-0">
                <Link href={`/app/calendar?day=${today()}&visit=${v.id}`} className="ring-focus flex items-center gap-2.5 rounded-lg">
                  <span className={`figure grid w-14 shrink-0 justify-items-center rounded-lg py-1 text-sm leading-tight font-semibold ${v.state === "DONE" ? "bg-well text-soft" : "bg-email-soft text-email"}`}>{time}<span className="text-[0.6875rem] font-medium">{half}</span></span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{v.person.name}</span><span className="block truncate text-sm text-soft">{v.title}</span></span>
                  {v.state === "CONFIRMED" ? <Tag tone="good">{VISITS.CONFIRMED.name}</Tag> : <Face face={v.person.face} />}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <Empty title="No visits today" action={<Button variant="outline" onClick={() => dispatch(show("visit"))}><CalendarPlus />Book a visit</Button>} />}
    </Card>
  );
}

function Team() {
  const { data = [] } = api.useTeamQuery();
  const paused = useMe()?.shop.paused;
  return (
    <Card night title="Your AI team" action={<Button variant="light" size="sm" nativeButton={false} render={<Link href="/app/team" />}>Open</Button>}>
      <ul className="grid gap-2.5">
        {data.map((h) => {
          const k = HELPERS[h.id];
          const on = h.on && !paused;
          return (
            <li key={h.id}><Link href={`/app/team/${h.id}`} className="ring-focus flex items-center gap-2.5 rounded-lg"><KindMark kind={k} full className="size-8" /><span className="min-w-0 flex-1 leading-tight"><span className="block text-sm font-medium">{k.name}</span><span className="block text-xs text-pine-soft">{plural(h.today, k.unit[0], k.unit[1])} today</span></span><span className="flex items-center gap-1.5 text-xs text-pine-soft"><Dot on={on} className={on ? "bg-lamp" : "bg-white/30"} />{on ? "On" : "Off"}</span></Link></li>
          );
        })}
      </ul>
    </Card>
  );
}
