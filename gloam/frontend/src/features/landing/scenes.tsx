"use client";

import { ArrowUp, Check, FileText, Mail, Table2 } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { cn } from "cn";
import { PersonMark, Tag } from "@/components/shared/bits";
import { Orb } from "@/components/three/orb";
import { Picture } from "@/components/three/picture";
import { Button } from "@/components/ui/button";
import type { Recipe } from "@/gen/views";

const pop = (i: number, start = 0.15) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: start + i * 0.12, duration: 0.35 } });
const Asked = ({ children }: { children: string }) => <motion.p {...pop(0, 0)} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-brand-on">{children}</motion.p>;

function Report() {
  const steps = ["Read sales-by-region.csv", "Compared July with the targets", "Wrote “Monday numbers”"];
  return (
    <div className="grid gap-5">
      <header className="flex items-center justify-between gap-3"><h3 className="font-semibold">Monday numbers</h3><Tag tone="good" icon={Check}>Done in 41 s</Tag></header>
      <ol className="grid gap-2.5">{steps.map((s, i) => <motion.li key={s} {...pop(i)} className="flex items-center gap-3 text-[0.9375rem]"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-good-soft text-good"><Check className="size-3.5" /></span>{s}</motion.li>)}</ol>
      <motion.article {...pop(4)} className="rounded-2xl border bg-sheet p-5">
        <h4 className="display text-xl">Sales in July</h4>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-soft">Four of five regions met their target. South is 2.4% under. The desk lamp sold best, as in June.</p>
      </motion.article>
    </div>
  );
}

const REGIONS: [name: string, sold: number, target: number][] = [["North", 48.2, 45], ["East", 41.6, 40], ["West", 39.1, 38], ["South", 36.1, 37], ["Online", 62.4, 55]];
function Numbers() {
  const [at, setAt] = useState<number>();
  const shown = at === undefined ? undefined : REGIONS[at];
  return (
    <div className="grid gap-5">
      <Asked>Which regions missed their target?</Asked>
      <p>South, by €900. The other four are above.</p>
      <figure>
        <figcaption className="mb-3 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-soft"><span>Sales in July, thousand euros. The line is the target.</span><span className="figure text-ink">{shown ? `${shown[0]}: ${shown[1]} of ${shown[2]}` : ""}</span></figcaption>
        <div className="grid gap-2.5" onMouseLeave={() => setAt(undefined)}>
          {REGIONS.map(([name, sold, target], i) => (
            <div key={name} onMouseEnter={() => setAt(i)} className="grid grid-cols-[4rem_1fr_2.75rem] items-center gap-3 text-sm">
              <span>{name}</span>
              <span className="relative h-7"><motion.span initial={{ width: 0 }} animate={{ width: `${(sold / 65) * 100}%` }} transition={{ delay: 0.2 + i * 0.07, type: "spring", stiffness: 120, damping: 20 }} className="absolute inset-y-1 left-0 rounded-r-[4px]" style={{ background: "var(--c1)", opacity: at === undefined || at === i ? 1 : 0.5 }} /><span className="absolute inset-y-0 w-0.5 bg-ink ring-2 ring-sheet" style={{ left: `${(target / 65) * 100}%` }} /></span>
              <span className="figure text-right">{sold}</span>
            </div>
          ))}
        </div>
      </figure>
    </div>
  );
}

function Files() {
  return (
    <div className="grid gap-5">
      <Asked>A customer got a broken lampshade. What do we do?</Asked>
      <motion.p {...pop(1)}>Send a new shade the same day. The customer keeps the broken one and does not need to send photos under €60.<sup className="figure ml-1 rounded bg-tint px-1.5 py-0.5 text-[0.6875rem] font-medium">1</sup></motion.p>
      <motion.blockquote {...pop(3)} className="rounded-2xl border bg-sheet p-4">
        <p className="mb-2.5 flex items-center gap-2 text-sm font-medium"><FileText className="size-4 text-soft" aria-hidden />returns-policy.md</p>
        <p className="text-[0.9375rem] leading-relaxed text-soft">Glass that arrives broken is replaced. <mark className="rounded bg-warn-soft px-0.5 text-ink">Send the new part the same day. The customer keeps the broken one.</mark> Photos are only needed above €60.</p>
      </motion.blockquote>
    </div>
  );
}

const LOOKS: { say: string; recipe: Recipe }[] = [
  { say: "Hills in the fog, early", recipe: { seed: 90210, form: "DUNES", colors: ["#f6d9c0", "#e59a7a", "#7c6fae", "#2f3f72", "#fbeede"], light: 0.6, soft: 0.5, grain: 0.15, count: 6, ratio: "16:9", prompt: "Hills in the fog, early" } },
  { say: "Poppies from very near", recipe: { seed: 777, form: "BLOOM", colors: ["#ffd3b0", "#ff7a45", "#d93a2b", "#5c2140", "#fff1df"], light: 0.6, soft: 0.5, grain: 0.12, count: 7, ratio: "16:9", prompt: "Poppies from very near" } },
  { say: "Ribbons in blue and rose", recipe: { seed: 5150, form: "RIBBON", colors: ["#c8d5ff", "#6d84e8", "#e9a5c4", "#28336e", "#ffffff"], light: 0.6, soft: 0.6, grain: 0.1, count: 5, ratio: "16:9", prompt: "Ribbons in blue and rose" } },
];
function Pictures() {
  const [at, setAt] = useState(0);
  return (
    <div className="grid gap-3">
      <div className="overflow-hidden rounded-2xl"><Picture key={at} recipe={LOOKS[at].recipe} size={900} /></div>
      <div className="flex flex-wrap gap-2">{LOOKS.map((l, i) => <button key={l.say} type="button" aria-pressed={at === i} onClick={() => setAt(i)} className={cn("ring-focus h-9 rounded-full border px-3.5 text-sm transition-colors", at === i ? "border-brand bg-brand text-brand-on" : "bg-sheet hover:bg-well")}>{l.say}</button>)}</div>
    </div>
  );
}

function Talk() {
  return (
    <div className="grid justify-items-center gap-3 text-center">
      <Orb state="speak" className="size-56 sm:size-64" />
      <p className="text-soft">“When does the paint for Halo 2 arrive?”</p>
      <p className="max-w-[30ch] text-lg leading-snug font-medium">On Thursday. The supplier wrote it in the letter from this morning.</p>
    </div>
  );
}

function Letter() {
  const [sent, setSent] = useState(false);
  return (
    <div className="grid gap-4">
      <div className="flex gap-3"><PersonMark name="Jonas Weber" /><div className="min-w-0"><p className="font-medium">Jonas Weber</p><p className="text-[0.9375rem] leading-relaxed text-soft">Hello, my lamp flickers since yesterday. Is this covered? The order was in May.</p></div></div>
      <motion.article {...pop(1)} className="rounded-2xl border bg-sheet p-5">
        <p className="mb-3 flex items-center gap-2 text-sm font-medium"><Mail className="size-4 text-soft" aria-hidden />First answer, by the inbox agent</p>
        <p className="text-[0.9375rem] leading-relaxed">Dear Jonas, yes, it is covered for three years. Please try another bulb first. If it still flickers, we send you a new driver, free of charge.</p>
        <div className="mt-4 flex min-h-10 flex-wrap items-center gap-2">{sent ? <motion.p role="status" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 text-sm font-medium text-good"><Check className="size-4" />Sent, because you said so. (Not really: this is a sample.)</motion.p> : <><Button onClick={() => setSent(true)}>Send it</Button><Button variant="outline">Change it</Button></>}</div>
      </motion.article>
    </div>
  );
}

export const SCENES: { hour: number; title: string; text: string; bar: string; icon: React.ReactNode; View: React.ComponentType }[] = [
  { hour: 8, title: "The report is already there", text: "An agent read the sales table at eight and wrote the page for the Monday meeting. You chose the day, the hour and what it may open.", bar: "Agents", icon: <Check />, View: Report },
  { hour: 9.75, title: "Ask your tables a question", text: "Put a CSV into the library and ask in plain words. Gloam does the sums itself, so the numbers are counted and not guessed.", bar: "Chat", icon: <Table2 />, View: Numbers },
  { hour: 11.5, title: "See where an answer comes from", text: "Each claim from your files carries a number. Open it and you see the sentence in the document.", bar: "Chat", icon: <FileText />, View: Files },
  { hour: 14, title: "Draw a cover for the shop", text: "Write what you want to see. The studio draws it on your own screen, and the same words can give four different pictures.", bar: "Studio", icon: <ArrowUp />, View: Pictures },
  { hour: 16.5, title: "Talk while your hands are busy", text: "Say it out loud and hear the answer. Everything is also written into the chat, so you can read it later.", bar: "Voice", icon: <ArrowUp />, View: Talk },
  { hour: 18, title: "Your yes sends the letter", text: "The inbox agent writes a first answer to every customer. It waits with you until you have read it.", bar: "Mail", icon: <Mail />, View: Letter },
];
