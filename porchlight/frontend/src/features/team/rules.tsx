"use client";

import { BellOff, HeartHandshake, MoonStar, Repeat2, Sun } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { Blocks, Card, Empty, Load, PageHead } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import { useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { Rules as RulesType } from "@/gen/views";
import { act } from "@/lib/act";
import { shortName } from "@/lib/format";
import { useMe, useOwner } from "@/lib/hooks";
import { ago, minuteText } from "@/lib/time";
import { api } from "@/store/api";

export function Rules() {
  const me = useMe();
  if (!me) return null;
  return (
    <Blocks>
      <PageHead back={{ href: "/app/team", name: "My AI team" }} title="Contact rules" note="When your team may write to people, how often, and whom it leaves alone. Answers to people who call or write to you work at any time." />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <RuleForm key={JSON.stringify(me.shop.rules)} rules={me.shop.rules} />
        <Alone />
      </div>
    </Blocks>
  );
}

const TRIES = [1, 2, 3, 4, 5];
const OUTREACH = [
  { id: "ASK", title: "Ask me first", about: "Every letter to a new business waits until you have read it." },
  { id: "AUTO", title: "Send on its own", about: "Letters go out inside these hours. You can read them afterwards." },
] as const;
function RuleForm({ rules }: { rules: RulesType }) {
  const owner = useOwner();
  const { values: v, set } = useForm<RulesType>(rules);
  const [change, { isLoading }] = api.useChangeRulesMutation();
  const dirty = (Object.keys(rules) as (keyof RulesType)[]).some((k) => rules[k] !== v[k]);
  const part = (m: number) => `${(m / 1440) * 100}%`;
  return (
    <form className="grid content-start gap-4" onSubmit={(e) => (e.preventDefault(), void act(change(v), "Saved. The rules count from now on."))}>
      <Card title="When may your team write?" note="Texts and letters wait until the morning when it is late.">
        <p className="display text-[1.75rem]">{minuteText(v.from)} to {minuteText(v.to)}</p>
        <div className="grid gap-2">
          <div aria-hidden className="relative h-11 overflow-hidden rounded-xl bg-pine">
            <span className="absolute inset-y-0 bg-[color-mix(in_oklab,var(--lamp),white_55%)] transition-[left,right] dark:bg-[color-mix(in_oklab,var(--lamp),var(--sheet)_30%)]" style={{ left: part(v.from), right: `calc(100% - ${part(v.to)})` }} />
            <MoonStar className="absolute top-3.5 left-3 size-4 text-white/70" /><Sun className="absolute top-3 size-5 -translate-x-1/2 text-[#8a5a0f]" style={{ left: part((v.from + v.to) / 2) }} /><MoonStar className="absolute top-3.5 right-3 size-4 text-white/70" />
          </div>
          <Slider aria-label="Allowed hours" disabled={!owner} min={0} max={1440} step={30} minStepsBetweenValues={2} value={[v.from, v.to]} onValueChange={(x) => { const [a, b] = x as number[]; set("from", a); set("to", b); }} />
          <div aria-hidden className="figure flex justify-between text-xs text-soft"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span></div>
        </div>
      </Card>
      <Card title="How often may it try?" note="When somebody does not answer, your team stops after this many times.">
        <div role="radiogroup" aria-label="How often" className="grid grid-cols-5 gap-2">{TRIES.map((n) => <button key={n} type="button" role="radio" disabled={!owner} aria-checked={v.maxTries === n} onClick={() => set("maxTries", n)} className={cn("ring-focus grid justify-items-center gap-1 rounded-xl border p-3 disabled:cursor-default", v.maxTries === n ? "border-moss bg-moss-soft" : "hover:bg-panel")}><span className="figure text-lg font-semibold">{n}</span><Repeat2 aria-hidden className={cn("size-4", v.maxTries === n ? "text-moss" : "text-soft")} /></button>)}</div>
      </Card>
      <Card title="Letters to new businesses">
        <div role="radiogroup" aria-label="Letters to new businesses" className="grid gap-2 sm:grid-cols-2">{OUTREACH.map((o) => <button key={o.id} type="button" role="radio" disabled={!owner} aria-checked={v.outreach === o.id} onClick={() => set("outreach", o.id)} className={cn("ring-focus grid content-start gap-1 rounded-xl border p-3 text-left text-sm disabled:cursor-default", v.outreach === o.id ? "border-moss bg-moss-soft" : "hover:bg-panel")}><span className="font-medium">{o.title}</span><span className="text-soft">{o.about}</span></button>)}</div>
      </Card>
      {owner ? <Button type="submit" size="lg" className="w-full sm:w-fit" disabled={!dirty || isLoading}>Save the rules</Button> : <p className="text-sm text-soft">Only the owner can change the rules.</p>}
    </form>
  );
}

function Alone() {
  const q = api.useAloneQuery();
  const [change] = api.useChangePersonMutation();
  return (
    <div className="grid content-start gap-4">
      <Card title="Left alone" note="They said stop. Nobody writes to them or calls them again.">
        <Load q={q} rows={2}>
          {(people) => (people.length ? (
            <ul className="grid">{people.map((p) => <li key={p.id} className="flex items-center gap-2.5 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><Link href={`/app/people/${p.id}`} className="ring-focus flex min-w-0 flex-1 items-center gap-2.5 rounded-lg"><Face face={p.face} /><span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block text-sm text-soft">{ago(p.lastSeen)}</span></span></Link><Button variant="outline" size="sm" onClick={() => void act(change({ id: p.id, leaveAlone: false }), `Your team may write to ${shortName(p.name)} again`)}>Undo</Button></li>)}</ul>
          ) : <Empty icon={BellOff} title="Nobody so far">Somebody only has to say “please stop”.</Empty>)}
        </Load>
      </Card>
      <Card night>
        <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-pine-lift"><HeartHandshake className="size-[1.125rem]" /></span>
        <ul className="grid gap-2 text-[0.9375rem]"><li>It always says that it is an AI.</li><li>It never makes up a price or an answer.</li><li>One “stop” is enough, on every channel.</li></ul>
      </Card>
    </div>
  );
}
