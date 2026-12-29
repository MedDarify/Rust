"use client";

import { Compass, FlaskConical, Mail, Send, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Bar, BarChart, LabelList, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS, ChartCard, Tip, tip } from "@/components/charts/parts";
import { Blocks, Card, Dot, Empty, KindMark, Load, Open, PageHead } from "@/components/shared/bits";
import { TradeMark } from "@/components/shared/face";
import { AreaField, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { ChartContainer } from "@/components/ui/chart";
import { Button } from "@/components/ui/button";
import type { HelperId, HelperSettings, HelperView } from "@/gen/views";
import { act } from "@/lib/act";
import { count, plural } from "@/lib/format";
import { useMe, useOwner } from "@/lib/hooks";
import { HELPER_IDS, HELPER_OF, HELPERS } from "@/lib/names";
import { addDays, ago, lengthLong, plainDay, today } from "@/lib/time";
import { api } from "@/store/api";
import { TalkItem } from "../talks/bits";
import { TalkBox } from "../visitor/talk-box";
import { HelperSwitch } from "./overview";

export function Helper({ id }: { id: HelperId }) {
  const q = api.useTeamQuery();
  const k = HELPERS[id];
  const paused = useMe()?.shop.paused;
  return (
    <Blocks>
      <Load q={q} rows={3} height="h-48">
        {(team) => {
          const h = team.find((x) => x.id === id);
          if (!h) return <Empty title="This helper is not on your team" />;
          return (
            <>
              <PageHead back={{ href: "/app/team", name: "My AI team" }} face={<KindMark kind={k} full className="hidden size-14 rounded-2xl sm:grid [&_svg]:size-6" />} title={k.name} note={k.about} action={<span className="flex h-9 items-center gap-2.5 rounded-lg border bg-sheet px-3 text-sm font-medium"><Dot on={h.on && !paused} />{h.on ? (paused ? "Lights out" : "Works") : "Has a break"}<HelperSwitch helper={h} /></span>} />
              <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid content-start gap-4">
                  <Week helper={h} />
                  {id === "visitors" ? <Lookups /> : id === "finder" ? null : <Latest id={id} />}
                  {id === "finder" && <Letters />}
                </div>
                <div className="grid content-start gap-4">
                  {id !== "visitors" && id !== "finder" && <Settings key={id} helper={h} />}
                  {id === "finder" && <Outreach />}
                  {(id === "phone" || id === "chat" || id === "email") && <Try id={id} />}
                  {id === "visitors" && <Card night title="How it knows" note="Many businesses have a network address with their name on it. Your team sees the business and the page, never a person." />}
                  <Card title="The others"><ul className="flex flex-wrap gap-2">{HELPER_IDS.filter((x) => x !== id).map((x) => <li key={x}><Link href={`/app/team/${x}`} title={HELPERS[x].name} aria-label={HELPERS[x].name} className="ring-focus block rounded-lg"><KindMark kind={HELPERS[x]} /></Link></li>)}</ul></Card>
                </div>
              </div>
            </>
          );
        }}
      </Load>
    </Blocks>
  );
}

type Point = { day: string; n: number };
function Week({ helper: h }: { helper: HelperView }) {
  const k = HELPERS[h.id];
  const now = today();
  const days: Point[] = h.last7.map((n, i) => ({ day: addDays(now, i - 6), n }));
  const all = h.last7.reduce((a, b) => a + b, 0);
  const DayTip = tip<Point>((d) => <Tip title={plainDay(d.day, { weekday: "long", month: "long", day: "numeric" })} lines={[{ name: k.name, value: count(d.n), color: k.color }]} />);
  return (
    <ChartCard title="The last 7 days" note={`${plural(all, k.unit[0], k.unit[1])}, ${h.today} of them today`} numbers={{ head: ["Day", k.name], rows: days.map((d) => [plainDay(d.day, { weekday: "short", month: "short", day: "numeric" }), d.n]) }}>
      <ChartContainer config={{}} className="aspect-auto h-44 w-full">
        <BarChart data={days} barCategoryGap="30%" margin={{ top: 22, right: 0, bottom: 0, left: 0 }} accessibilityLayer>
          <XAxis dataKey="day" {...AXIS} tickFormatter={(d: string) => (d === now ? "Today" : plainDay(d, { weekday: "short" }))} />
          <YAxis hide allowDecimals={false} />
          <Tooltip cursor={{ fill: "var(--panel)" }} content={<DayTip />} />
          <Bar dataKey="n" fill={k.color} radius={[4, 4, 0, 0]} maxBarSize={56} minPointSize={2} animationDuration={500}><LabelList dataKey="n" position="top" offset={8} className="fill-[var(--ink)] text-xs font-semibold" /></Bar>
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
}

function Latest({ id }: { id: HelperId }) {
  const channel = (Object.keys(HELPER_OF) as (keyof typeof HELPER_OF)[]).find((c) => HELPER_OF[c] === id);
  const q = api.useTalksQuery({ channel });
  return (
    <Card title={id === "reminders" ? "The last texts" : "The last conversations"} action={<Open href={`/app/conversations?channel=${channel}`}>All</Open>}>
      <Load q={q} rows={1}>{(d) => (d.talks.length ? <ul className="-m-2.5">{d.talks.slice(0, 5).map((t) => <li key={t.id}><TalkItem talk={t} /></li>)}</ul> : <Empty title="Nothing yet" />)}</Load>
    </Card>
  );
}

const HOURS = [2, 4, 12, 24, 48, 72].map((h) => ({ value: String(h), label: h < 48 ? `${h} hours before` : `${h / 24} days before` }));
/** What the owner can decide about one helper. */
function Settings({ helper: h }: { helper: HelperView }) {
  const owner = useOwner();
  const shop = useMe()?.shop.name ?? "";
  const { values, set, text } = useForm<HelperSettings>(h.settings);
  const [change, { isLoading }] = api.useChangeHelperMutation();
  const keys = ({ phone: ["greeting", "book", "askContact"], chat: ["greeting", "book", "askContact"], email: ["greeting", "signature", "book"], reminders: ["hoursBefore"], finder: [], visitors: [] } satisfies Record<HelperId, (keyof HelperSettings)[]>)[h.id] as (keyof HelperSettings)[];
  const has = (k: keyof HelperSettings) => keys.includes(k);
  const dirty = keys.some((k) => values[k] !== h.settings[k]);
  const save = () => act(change({ id: h.id, ...Object.fromEntries(keys.map((k) => [k, values[k]])) }), "Saved. It works from the next message on.");
  return (
    <Card title="How it works">
      <form className="grid gap-4" onSubmit={(e) => (e.preventDefault(), void save())}>
        <fieldset disabled={!owner} className="grid gap-4">
          {has("greeting") && <AreaField label={h.id === "email" ? "How it begins a letter" : "What it says first"} hint="It always says that it is an AI." maxLength={300} {...text("greeting")} />}
          {has("signature") && <TextField label="How it signs" maxLength={120} {...text("signature")} />}
          {has("book") && <SwitchField label="May book visits" hint="It offers the next free times of your calendar." checked={values.book} disabled={!owner} onChange={(v) => set("book", v)} />}
          {has("askContact") && <SwitchField label="Asks for a name and a number" hint="So you can call back." checked={values.askContact} disabled={!owner} onChange={(v) => set("askContact", v)} />}
          {has("hoursBefore") && <PickField label="When does the text go out?" value={String(values.hoursBefore)} onChange={(v) => set("hoursBefore", Number(v))} options={HOURS} />}
        </fieldset>
        {h.id === "reminders" && <div className="grid gap-1.5"><p className="text-sm font-medium">What people get</p><p className="rounded-2xl rounded-bl-md bg-reminders-soft p-3 text-[0.9375rem]">Hi Dora, this is the AI helper of {shop}. We visit you tomorrow at 2 PM: Plan the garden. Is that still good for you?</p></div>}
        {owner ? <Button type="submit" size="lg" disabled={!dirty || isLoading}>Save</Button> : <p className="text-sm text-soft">Only the owner can change this.</p>}
      </form>
    </Card>
  );
}

/** A test talk with this helper, right on the page. */
function Try({ id }: { id: "phone" | "chat" | "email" }) {
  const [begin, { data, isLoading }] = api.useTryHelperMutation();
  const [n, setN] = useState(0);
  return (
    <Card night={!data} title="Try it yourself" note="You are the customer. A test counts nowhere." action={data && <Button variant="outline" size="sm" onClick={() => void begin(id).then(() => setN(n + 1))}>Start again</Button>}>
      {data ? <TalkBox key={data.token} token={data.token} placeholder={id === "email" ? "Write a letter" : "Do you build patios?"} className="h-96" /> : <Button variant="light" size="lg" disabled={isLoading} onClick={() => void act(begin(id))}><FlaskConical />Start a test</Button>}
    </Card>
  );
}

function Outreach() {
  const me = useMe();
  if (!me) return null;
  const ask = me.shop.rules.outreach === "ASK";
  return (
    <Card title="What it may do" action={<Open href="/app/team/rules">Rules</Open>}>
      <p className="flex items-start gap-2.5 text-sm"><ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-moss" />{ask ? "Every letter waits for your yes before it goes out." : "It sends letters on its own, inside the hours of your contact rules."}</p>
      <p className="flex items-start gap-2.5 text-sm"><Mail aria-hidden className="mt-0.5 size-4 shrink-0 text-moss" />Each letter says who writes, and how to say no.</p>
    </Card>
  );
}
function Letters() {
  const { data } = api.useFinderQuery();
  if (!data) return null;
  const w = data.counts.WAITING;
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl bg-finder-soft p-4">
      <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-sheet text-finder"><Compass className="size-[1.125rem]" /></span>
      <div className="min-w-0 flex-1 basis-56"><h2 className="font-semibold">{w ? `${plural(w, "letter waits", "letters wait")} for your yes` : "No letter waits for you"}</h2><p className="mt-0.5 text-sm text-soft">{data.counts.REPLIED} businesses wrote back so far.</p></div>
      <Button nativeButton={false} render={<Link href="/app/team/letters" />}><Send />Read the letters</Button>
    </section>
  );
}

/** Businesses that looked at the website. */
function Lookups() {
  const q = api.useLookupsQuery();
  const [write, { isLoading }] = api.useInviteLookupMutation();
  return (
    <Card title="Who looked at your website" note={q.data && `${plural(q.data.week, "business", "businesses")} in 7 days, ${q.data.before} in the 7 days before`}>
      <Load q={q} rows={2}>
        {({ lookups }) => (
          <ul className="grid">
            {lookups.slice(0, 12).map((l) => (
              <li key={l.id} className="flex items-center gap-2.5 border-b py-2.5 first:pt-0 last:border-0 last:pb-0">
                <TradeMark trade={l.trade} className="bg-visitors-soft text-visitors" />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{l.business}<span className="font-normal text-soft">, {l.place}</span></span><span className="block truncate text-sm text-soft">Read {l.page}{l.pages > 1 && ` and ${plural(l.pages - 1, "more page")}`} for {lengthLong(l.seconds)}, {ago(l.at)}</span></span>
                <Button variant="outline" size="sm" disabled={isLoading} onClick={() => void act(write(l.id), `A letter to ${l.business} is ready for you`)}><Mail />Write to them</Button>
              </li>
            ))}
          </ul>
        )}
      </Load>
    </Card>
  );
}
