"use client";

import { BellOff, Check, Hand, MessageCircle, MoonStar, PencilLine, RotateCcw, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Spotlight } from "@/components/aceternity/spotlight";
import { Card, KindMark } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import { Logo } from "@/components/shell/logo";
import { LazyPorch } from "@/components/three/lazy-porch";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { HELPER_IDS, HELPERS } from "@/lib/names";
import { Night, Says } from "./night";

const PARTS = [["#night", "One night"], ["#team", "The team"], ["#yes", "You decide"]] as const;
export function Landing() {
  return (
    <div className="mx-auto grid max-w-[96rem] grid-cols-1 gap-4 p-4">
      <header className="card flex items-center gap-4 p-2.5 pl-4">
        <Link href="/" className="ring-focus flex rounded-lg"><Logo /></Link>
        <nav aria-label="On this page" className="mx-auto hidden gap-1 md:flex">{PARTS.map(([href, name]) => <a key={href} href={href} className="ring-focus rounded-lg px-3 py-2 text-sm font-medium text-soft hover:bg-panel hover:text-ink">{name}</a>)}</nav>
        <Button className="max-md:ml-auto" size="lg" nativeButton={false} render={<Link href="/login" />}>Sign in</Button>
      </header>
      <main className="grid grid-cols-1 gap-4"><Hero /><Night /><Team /><div id="yes" className="grid scroll-mt-4 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"><Approve /><Promises /></div><Last /></main>
      <footer className="card flex flex-wrap items-center justify-between gap-4 p-4 text-sm text-soft"><Logo className="text-ink" /><p>Fernhill Gardens is a made-up shop. Its texts, emails and calls never leave this computer.</p></footer>
    </div>
  );
}

const HOME = {
  on: { title: ["The shop closes at five.", "The light stays on."], text: "Porchlight is an AI team for small shops. It picks up the phone, answers chats and emails, books visits, and asks you when it isn’t sure." },
  off: { title: ["It’s dark,", "and the phone rings."], text: "Nobody picks up, so they call the next shop on the list. Turn the light back on." },
};
function Hero() {
  const [on, setOn] = useState(true);
  const words = on ? HOME.on : HOME.off;
  return (
    <section className="night relative isolate flex min-h-[min(44rem,calc(100dvh-7rem))] flex-col overflow-hidden max-lg:min-h-[48rem]">
      <LazyPorch on={on} aside className="-z-10 max-lg:top-80" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgb(10_30_26/0.82),rgb(10_30_26/0.5)_42%,transparent_66%)] max-lg:bg-[linear-gradient(var(--pine)_20rem,transparent_29rem)]" />
      <div className="flex max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-10 lg:justify-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={String(on)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="grid gap-4 lg:min-h-[17rem] lg:content-end">
            <h1 className="display text-[2.25rem] sm:text-[3.75rem]">{words.title.map((t) => <span key={t} className="block">{t}</span>)}</h1>
            <p className="max-w-[46ch] text-[1.0625rem] text-white/85">{words.text}</p>
          </motion.div>
        </AnimatePresence>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" variant="light" nativeButton={false} render={<Link href="/chat" />}><MessageCircle />Talk to the AI team</Button>
          <Button size="lg" variant="lift" nativeButton={false} render={<Link href="/login" />}>Look around inside</Button>
        </div>
      </div>
      <label className="m-4 mt-0 flex w-fit cursor-pointer items-center gap-2.5 rounded-xl bg-[#0a1e1a]/80 p-2.5 pr-4 text-sm font-medium backdrop-blur-sm sm:absolute sm:right-0 sm:bottom-0"><Switch checked={on} onCheckedChange={setOn} />{on ? "The light is on" : "The light is off"}</label>
    </section>
  );
}

function Team() {
  return (
    <section id="team" className="grid scroll-mt-4 gap-4 lg:grid-cols-4">
      <Card className="content-between gap-4 bg-moss-soft sm:max-lg:col-span-full lg:row-span-2">
        <h2 className="display text-[2rem]">Six helpers, each with one job</h2>
        <p className="text-soft">Turn on the ones you need. They share one list of people, one calendar and the answers you approved.</p>
      </Card>
      <ul className="grid gap-4 sm:grid-cols-2 lg:col-span-3 lg:row-span-2 lg:grid-cols-3">
        {HELPER_IDS.map((id) => { const h = HELPERS[id]; return <li key={id} className="card grid content-start gap-4 p-4"><KindMark kind={h} /><div><h3 className="font-semibold">{h.name}</h3><p className="mt-1 text-sm text-soft">{h.about}</p></div></li>; })}
      </ul>
    </section>
  );
}

const FIRST = "Yes, as long as the ground isn’t frozen. January is fine for most trees.";
/** The most important rule of the product, to try out: nothing new is said before the owner agrees. */
function Approve() {
  const [step, setStep] = useState<"ask" | "edit" | "sent">("ask");
  const [text, setText] = useState(FIRST);
  return (
    <Card title={<span className="display text-[2rem]">It asks before it says something new</span>} note="Try it. You are the owner now." action={step === "sent" && <Button variant="outline" onClick={() => { setText(FIRST); setStep("ask"); }}><RotateCcw />Again</Button>}>
      <div className="grid min-h-[19rem] content-start gap-4 rounded-xl bg-panel p-4">
        <div className="flex items-center gap-2.5"><Face face={{ skin: 1, hair: 3, style: 3, shirt: 1, extra: 0, back: 2 }} className="size-9" /><p className="font-semibold">Kira asks<span className="block text-sm font-normal text-soft">On the website, just now</span></p></div>
        <div className="grid gap-2">
          <Says>Do you also plant trees in winter?</Says>
          <AnimatePresence mode="wait" initial={false}>
            {step === "sent" ? (
              <motion.div key="sent" initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 30 }} className="grid gap-4">
                <Says mine>{text}</Says>
                <p role="status" className="flex items-start gap-2 text-sm text-soft"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-moss" />Sent to Kira. The next time somebody asks this, your team answers on its own.</p>
              </motion.div>
            ) : (
              <motion.div key="ask" exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }} className="card grid gap-4 p-4">
                <div className="grid gap-2"><p className="text-sm font-medium">Your team would say</p>{step === "edit" ? <Textarea aria-label="Your answer" autoFocus maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /> : <p>{text}</p>}</div>
                <div className="flex flex-wrap gap-2"><Button size="lg" disabled={!text.trim()} onClick={() => setStep("sent")}><Check />{step === "edit" ? "Say this" : "Yes, say that"}</Button>{step === "ask" && <Button size="lg" variant="outline" onClick={() => setStep("edit")}><PencilLine />Change it</Button>}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Card>
  );
}
const PROMISES = [
  { icon: ShieldCheck, title: "It says that it is an AI", about: "In the first sentence, on the phone and in writing." },
  { icon: MoonStar, title: "It lets people sleep", about: "Texts and letters go out only in the hours you allow." },
  { icon: BellOff, title: "It stops when somebody says stop", about: "From then on nobody writes to them or calls them." },
  { icon: Hand, title: "It hands over", about: "When somebody wants a person, or is upset, you get the conversation with everything that was said." },
];
const Promises = () => (
  <Card title={<span className="display text-[2rem]">Four rules it keeps</span>}>
    <ul className="grid flex-1 content-between gap-4">{PROMISES.map((p) => <li key={p.title} className="flex gap-2.5"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-moss-soft text-moss"><p.icon className="size-[1.125rem]" /></span><div><h3 className="font-semibold">{p.title}</h3><p className="text-sm text-soft">{p.about}</p></div></li>)}</ul>
  </Card>
);
function Last() {
  return (
    <section className="night relative grid justify-items-center gap-4 overflow-hidden px-4 py-16 text-center">
      <Spotlight className="-top-40 left-0 md:-top-20 md:left-60" fill="#f4c95d" />
      <h2 className="display relative z-[2] text-[2.5rem] sm:text-[3rem]">Go home on time</h2>
      <p className="relative z-[2] max-w-[44ch] text-pine-soft">Open the sample shop, let a pretend customer call, and watch the team at work.</p>
      <div className="relative z-[2] flex flex-wrap justify-center gap-2"><Button size="lg" variant="light" nativeButton={false} render={<Link href="/login" />}>Open the sample shop</Button><Button size="lg" variant="lift" nativeButton={false} render={<Link href="/chat" />}>Be the customer</Button></div>
    </section>
  );
}
