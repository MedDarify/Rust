"use client";

import { Check, DoorClosed, DoorOpen, Hand, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { ContainerScroll } from "@/components/aceternity/container-scroll";
import { AgentMark, agentName, ByAgent } from "@/components/agents/parts";
import { ImpactTable } from "@/components/agents/proposal";
import { Logo } from "@/components/art/logo";
import type { Choice, Moment } from "@/components/three/road-stage";
import { RoadView } from "@/components/three/road-view";
import { TruckView } from "@/components/three/truck-view";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import scene from "@/gen/scene.json";
import { asksBecause, type Rules, type Wish } from "@/lib/alone";
import { km, mad } from "@/lib/format";
import type { Pallet } from "@/lib/types";

const WRAP = "mx-auto w-full max-w-[86rem] px-5 sm:px-8 lg:px-12";

export function Landing() {
  return (
    <div className="overflow-x-clip">
      <Question />
      <main className="relative z-1 rounded-t-[2rem] bg-sheet sm:rounded-t-[2.75rem]">
        <Desk />
        <Limits />
        <Inside />
        <Customer />
      </main>
      <Close />
    </div>
  );
}

function Header() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <header className={cn(WRAP, "relative z-2 flex items-center justify-between gap-4 py-5 sm:py-7")}>
      <Link href="/" className="ring-focus rounded-xl"><Logo /></Link>
      <nav aria-label="Site" className="flex items-center gap-1 text-sm">
        <a href="#limits" className="ring-focus rounded-full px-3 py-2 hover:bg-ink/5 max-md:hidden">Who decides</a>
        <a href="#truck" className="ring-focus rounded-full px-3 py-2 hover:bg-ink/5 max-md:hidden">The truck</a>
        <a href="#customer" className="ring-focus rounded-full px-3 py-2 hover:bg-ink/5 max-md:hidden">Your customers</a>
        <button type="button" aria-label="Switch between light and dark" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="ring-focus grid size-9 place-items-center rounded-full hover:bg-ink/5"><Moon className="size-4 dark:hidden" /><Sun className="hidden size-4 dark:block" /></button>
        <Button variant="dark" className="ml-1 h-9 px-4" nativeButton={false} render={<Link href="/login" />}>Sign in</Button>
      </nav>
    </header>
  );
}

/* ---------- A real question, and what happens after the answer ---------- */

const START = 9 * 60 + 20;
const WINDOW = "13:00 to 14:00";
const at = (min: number) => `${String(Math.floor((START + min) / 60)).padStart(2, "0")}:${String((START + min) % 60).padStart(2, "0")}`;
const ARRIVES = { turn: at(scene.turn.minutes), stay: at(scene.stay.minutes) };
const EXTRA = Math.round(scene.turn.km - scene.stay.km);
const SAYS: Record<Choice, [driving: string, there: string]> = {
  ask: [`The A5 is jammed. Send this truck over the ${scene.via}?`, ""],
  turn: [`It takes the ${scene.via} and arrives at ${ARRIVES.turn}`, `It arrived at ${ARRIVES.turn}, inside its window`],
  stay: [`It stays on the A5 and arrives at ${ARRIVES.stay}`, `It arrived at ${ARRIVES.stay}, almost three hours late`],
};

function doing(way: "turn" | "stay", m: Moment) {
  if (m.done) return `At the door, after ${km(scene[way].km)}`;
  if (m.stands) return "The driver takes the 45 minute break";
  const part = scene[way].parts.findLast((p) => p.from <= m.km);
  if (part && "jam" in part && part.jam) return "In the jam, at 9 km an hour";
  return part?.road ? `On the ${part.road}, ${km(m.km)} behind it` : `In town, ${km(m.km)} behind it`;
}

function Question() {
  const [choice, setChoice] = useState<Choice>("ask");
  const [move, setMove] = useState<Moment>({ minutes: 0, km: 22, stands: false, done: false });
  const answer = (c: Choice) => {
    setMove({ minutes: 0, km: 22, stands: false, done: false });
    setChoice(c);
  };
  return (
    <section className="relative flex flex-col lg:h-[min(100svh,64rem)] lg:min-h-[46rem]">
      <Header />
      <RoadView choice={choice} onMove={setMove} label={`A model of the roads in the north of Morocco. A truck is on its way from Rabat to Tangier. The A5 is jammed for ${km(scene.jam)} before Larache. The ${scene.via} leads past it.`} className="h-[62svh] max-lg:relative max-lg:order-2 max-lg:mt-2 lg:absolute lg:inset-0 lg:h-auto" />
      <div className={cn(WRAP, "relative z-1 max-lg:contents lg:pointer-events-none lg:flex lg:flex-1 lg:flex-col")}>
        <div className="order-1 px-5 pt-4 sm:px-8 lg:max-w-[30rem] lg:px-0 lg:pt-[7vh] xl:max-w-[42rem]">
          <h1 aria-live="polite" className="thin text-[2.875rem] leading-[1.02] sm:text-6xl xl:text-[4.75rem] xl:leading-[0.98]">{SAYS[choice][move.done ? 1 : 0]}</h1>
          <div className="mt-7 flex flex-wrap gap-2 lg:pointer-events-auto">
            {choice === "ask" ? (
              <>
                <Button className="h-12 px-6 text-base" onClick={() => answer("turn")}>Send it over the {scene.via}</Button>
                <Button variant="outline" className="h-12 px-6 text-base" onClick={() => answer("stay")}>Stay on the A5</Button>
              </>
            ) : <Button variant="outline" className="h-12 px-6 text-base" onClick={() => answer("ask")}>Ask me again</Button>}
          </div>
        </div>
        <p className="order-4 max-w-[44ch] px-5 pt-8 pb-14 text-soft sm:px-8 lg:max-w-[42ch] lg:px-0 lg:pt-10 lg:pb-0">Waybill is software for the people who send trucks. Six agents watch every load and ask you questions like this one. Nothing big happens without your yes.</p>
      </div>
      <aside aria-label="What it changes" className="relative z-1 order-3 mx-5 rounded-2xl bg-sheet p-4 shadow-[0_24px_60px_-30px_rgb(0_0_0/0.45)] max-lg:-mt-10 sm:mx-8 lg:absolute lg:right-12 lg:bottom-12 lg:mx-0 lg:w-[19.5rem] 2xl:right-[calc((100vw-86rem)/2+3rem)]">
        <ByAgent agent="ROUTE" />
        {choice === "ask" ? (
          <div className="mt-3"><ImpactTable next={`Over the ${scene.via}`} impact={[{ label: "Arrives", now: ARRIVES.stay, next: ARRIVES.turn, better: true }, { label: "Window", now: "missed", next: "met", better: true }, { label: "Way", now: km(scene.stay.km), next: km(scene.turn.km), better: false }]} /></div>
        ) : (
          <div className="mt-3">
            <p className="thin figure text-5xl">{at(move.minutes)}</p>
            <p className="mt-1.5 text-sm">{doing(choice, move)}</p>
            <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-well"><div className={cn("h-full origin-left", choice === "turn" ? "bg-brand" : "bg-bad")} style={{ transform: `scaleX(${move.minutes / scene[choice].minutes})` }} /></div>
          </div>
        )}
        <p className="mt-3 border-t pt-3 text-[0.8125rem] text-soft">The factory in Tangier takes the load from {WINDOW}.</p>
      </aside>
    </section>
  );
}

/* ---------- The desk ---------- */

function Picture({ name, alt, wide, high, className, sizes }: { name: string; alt: string; wide: number; high: number; className?: string; sizes: string }) {
  return (
    <>
      <Image src={`/pictures/${name}.webp`} alt={alt} width={wide} height={high} sizes={sizes} className={cn("dark:hidden", className)} />
      <Image src={`/pictures/${name}-dark.webp`} alt={alt} width={wide} height={high} sizes={sizes} className={cn("hidden dark:block", className)} />
    </>
  );
}

function Desk() {
  return (
    <section className="px-3 pt-3 sm:px-4 sm:pt-4">
      <div className="overflow-hidden rounded-[1.6rem] bg-brand px-3 pt-20 text-white sm:rounded-[2.25rem] sm:px-4 sm:pt-28 lg:px-8 dark:bg-[#4a21cb]">
        <div className="mx-auto grid max-w-[80rem] gap-x-16 gap-y-5 max-sm:px-2 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <h2 className="thin text-5xl leading-[1.02] sm:text-6xl lg:text-7xl">The whole day on one desk</h2>
          <p className="max-w-[46ch] text-lg text-white/85">Loads, trucks, drivers, papers and messages stand in one place. The first page says what needs you now, and what can wait.</p>
        </div>
        <div className="mt-14 -mb-10 sm:-mb-24"><ContainerScroll><Picture name="today" alt="The first page of Waybill: a map with all trucks, the loads of today and the questions of the agents" wide={2160} high={1350} sizes="(min-width: 1200px) 1254px, (min-width: 640px) 94vw, 180vw" className="w-full max-sm:w-[185%] max-sm:max-w-none" /></ContainerScroll></div>
      </div>
    </section>
  );
}

/* ---------- Who decides ---------- */

const WISHES: Wish[] = [
  { id: "road", agent: "ROUTE", title: `Send the truck over the ${scene.via}`, note: `${EXTRA} extra kilometres`, km: EXTRA, money: Math.round(EXTRA * 3.6) },
  { id: "match", agent: "DISPATCH", title: "Give a load to the driver who fits best", note: "Fits 92 of 100" },
  { id: "cold", agent: "DISPATCH", title: "Give a load of fish to Jamal", note: "It has to stay at 2 °C", cold: true },
  { id: "tell", agent: "CUSTOMER", title: "Tell a customer about a delay of 25 minutes", note: "It is 22:10", writes: true, hour: 22 },
  { id: "brakes", agent: "FLEET", title: "Book new brakes for a truck", note: mad(1900), money: 1900 },
  { id: "rest", agent: "DISPATCH", title: "Let a driver skip the 45 minute break", note: "It would save the window", never: "Rest rules come first. Nobody can switch this off." },
];

function Limits() {
  const [rules, setRules] = useState<Rules>({ km: 20, money: 1500, cold: true, quiet: true });
  const set = (r: Partial<Rules>) => setRules((old) => ({ ...old, ...r }));
  const alone = WISHES.filter((w) => !asksBecause(w, rules)).length;
  return (
    <section id="limits" className={cn(WRAP, "grid gap-x-20 gap-y-12 py-24 sm:py-36 lg:grid-cols-[1fr_1.15fr]")}>
      <div>
        <h2 className="thin text-5xl leading-[1.02] sm:text-6xl">You decide how much they do alone</h2>
        <p className="mt-5 max-w-[46ch] text-lg text-soft">An agent asks when a task is outside your limits. Move the limits and see which of these six tasks still wait for you.</p>
        <div className="mt-10 grid max-w-md gap-7">
          <Range label="Extra kilometres" value={rules.km} max={60} step={5} says={km(rules.km)} onChange={(v) => set({ km: v })} />
          <Range label="Spending limit" value={rules.money} max={3000} step={100} says={mad(rules.money)} onChange={(v) => set({ money: v })} />
          <Flip label="Cold loads need a person" on={rules.cold} onChange={(cold) => set({ cold })} />
          <Flip label="No messages to customers at night" on={rules.quiet} onChange={(quiet) => set({ quiet })} />
        </div>
      </div>
      <div>
        <p aria-live="polite" className="text-lg font-medium">{alone === 0 ? "All six ask you" : `${alone} done alone, ${WISHES.length - alone} ask you`}</p>
        <ul className="mt-4 border-t">
          {WISHES.map((w) => {
            const why = asksBecause(w, rules);
            return (
              <li key={w.id} className="flex items-start gap-3.5 border-b py-4">
                <AgentMark agent={w.agent} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{w.title}</p>
                  <p className="text-sm text-soft"><span className="sr-only">{agentName(w.agent)}. </span>{w.note}. {why ?? "Inside all limits."}</p>
                </div>
                <span className={cn("mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.8125rem] font-medium", w.never ? "bg-bad-soft text-bad-ink" : why ? "bg-well text-ink" : "bg-lime text-lime-ink")}>{w.never ? "Never" : why ? <><Hand className="size-3.5" aria-hidden />Asks you</> : <><Check className="size-3.5" aria-hidden />Alone</>}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 max-w-[60ch] text-sm text-soft">The agents are written rules that work with live data. They are not a chatbot, and every question shows the numbers behind it.</p>
      </div>
    </section>
  );
}
function Range({ label, value, max, step, says, onChange }: { label: string; value: number; max: number; step: number; says: string; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-3 flex justify-between gap-4"><span aria-hidden>{label}</span><span className="figure font-medium">{says}</span></div>
      <Slider aria-label={label} value={[value]} max={max} step={step} onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : (v as number))} />
    </div>
  );
}
const Flip = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) => <label className="flex cursor-pointer items-center justify-between gap-4">{label}<Switch checked={on} onCheckedChange={onChange} /></label>;

/* ---------- The truck ---------- */

const LOAD: Pallet[] = Array.from({ length: 22 }, (_, i) => ({ slot: i + 1, kg: [620, 540, 710, 480, 660][i % 5], code: `${i + 1}`, priority: i > 17 }));

function Inside() {
  const [open, setOpen] = useState(true);
  return (
    <section id="truck" className="px-3 sm:px-4">
      <div className="relative overflow-hidden rounded-[1.6rem] bg-panel sm:rounded-[2.25rem]">
        <div className="relative z-1 mx-auto flex max-w-[84rem] flex-wrap items-end justify-between gap-6 px-5 pt-16 sm:px-4 sm:pt-24 lg:px-8">
          <h2 className="thin max-w-[16ch] text-5xl leading-[1.02] sm:text-6xl">See the load before the doors open</h2>
          <div className="max-w-[40ch]">
            <p className="text-soft">Every pallet has its place and its weight. The violet ones go out first, so they stand at the doors. Turn the truck with your finger or the mouse.</p>
            <Button variant="dark" className="mt-4 h-10 px-4" onClick={() => setOpen(!open)}>{open ? <DoorClosed /> : <DoorOpen />}{open ? "Close the trailer" : "Look inside"}</Button>
          </div>
        </div>
        <TruckView label={open ? "A truck with a clear trailer and 22 pallets in it" : "A truck with a closed trailer"} pallets={open ? LOAD : undefined} moving={!open} className="h-[22rem] sm:h-[34rem]" />
      </div>
    </section>
  );
}

/* ---------- The customer ---------- */

const SEES = [
  { title: "Where the truck is", text: "The town it is near, and how long ago it was seen there." },
  { title: "When it arrives", text: "The time moves with the traffic. If the load gets late, the page says so first." },
  { title: "Nothing about the others", text: "The link shows one load. It stops working on its own after some days." },
];

function Customer() {
  return (
    <section id="customer" className={cn(WRAP, "grid items-center gap-x-20 gap-y-14 py-24 sm:py-36 lg:grid-cols-[1fr_1fr]")}>
      <div className="relative order-2 mx-auto w-full max-w-[22rem]">
        <div className="rounded-[2.75rem] bg-[#131312] p-2.5 shadow-[0_50px_90px_-50px_rgb(0_0_0/0.6)] dark:ring-1 dark:ring-white/15"><div className="overflow-hidden rounded-[2.15rem]"><Picture name="track" alt="The page a customer sees on the phone: when the load arrives and where the truck is" wide={780} high={1688} sizes="352px" className="w-full" /></div></div>
      </div>
      <div>
        <h2 className="thin text-5xl leading-[1.02] sm:text-6xl">Your customer stops calling</h2>
        <p className="mt-5 max-w-[46ch] text-lg text-soft">Send a link with the load. It opens on every phone, without an account.</p>
        <dl className="mt-10 max-w-lg border-t">
          {SEES.map((s) => <div key={s.title} className="grid gap-1 border-b py-5 sm:grid-cols-[13rem_1fr] sm:gap-6"><dt className="font-medium">{s.title}</dt><dd className="text-soft">{s.text}</dd></div>)}
        </dl>
      </div>
    </section>
  );
}

/* ---------- The end ---------- */

function Close() {
  return (
    <footer className="bg-sheet px-3 pb-3 sm:px-4 sm:pb-4">
      <div className="rounded-[1.6rem] bg-lime px-5 py-16 text-lime-ink sm:rounded-[2.25rem] sm:px-4 sm:py-24 lg:px-8">
        <div className="mx-auto max-w-[80rem]">
          <h2 className="thin max-w-[14ch] text-[3.25rem] leading-[0.98] sm:text-8xl">Sit down at the desk</h2>
          <p className="mt-6 max-w-[46ch] text-lg">A sample company is ready, with trucks on the road and questions that wait. Sign in as the owner, a dispatcher or someone who only looks.</p>
          <Button nativeButton={false} className="mt-8 h-12 bg-[#131312] px-6 text-base text-white hover:bg-[#131312]/85" render={<Link href="/login" />}>Open the sample company</Button>
          <div className="mt-20 flex flex-wrap justify-between gap-x-10 gap-y-3 border-t border-lime-ink/20 pt-5 text-sm">
            <p className="max-w-[70ch]">Waybill is a sample project. The company, its people and its loads are made up. The roads are real, © <a className="underline underline-offset-4" href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</p>
            <a className="ring-focus rounded-sm underline underline-offset-4" href="/api/docs/index.html">For developers: the API</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
