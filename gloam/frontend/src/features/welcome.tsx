"use client";

import { Bot, ChartNoAxesColumn, Check, FileSearch, Image as ImageIcon, type LucideIcon, Mail, PenLine } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import type { SkyChoice, Tone } from "@/gen/views";
import { act } from "@/lib/act";
import { firstName } from "@/lib/format";
import { useMe } from "@/lib/hooks";
import { hourOfSky, skyAt, skyCss } from "@/lib/sky";
import { hourOf } from "@/lib/time";
import { api } from "@/store/api";

const USES: { id: string; name: string; about: string; icon: LucideIcon; color: string }[] = [
  { id: "numbers", name: "Ask about numbers", about: "Sums, charts and targets from tables", icon: ChartNoAxesColumn, color: "#4c5fd5" },
  { id: "files", name: "Find things in files", about: "Answers with the sentence they come from", icon: FileSearch, color: "#0a9a86" },
  { id: "writing", name: "Write", about: "Plans, letters and notes to start from", icon: PenLine, color: "#8a3f9e" },
  { id: "mail", name: "Answer mail", about: "First answers, sent only after your yes", icon: Mail, color: "#d9662b" },
  { id: "pictures", name: "Draw pictures", about: "Backgrounds and covers from a sentence", icon: ImageIcon, color: "#b98200" },
  { id: "automation", name: "Let agents work", about: "Reports and checks on a schedule", icon: Bot, color: "#5d6072" },
];
const SKIES: [SkyChoice, string][] = [["CLOCK", "Like the clock"], ["DAWN", "Morning"], ["DAY", "Midday"], ["DUSK", "Evening"], ["NIGHT", "Night"]];
const TONES: [Tone, string, string][] = [["BALANCED", "Neutral", "South is 2.4% under its target. North and East are above."], ["WARM", "Warm", "Good news first: North and East are above target. South needs a little help, it is 2.4% under."], ["DIRECT", "Direct", "South: 2.4% under. North, East: above."]];

export function Welcome() {
  const me = useMe();
  const [step, setStep] = useState(0);
  const [uses, setUses] = useState<string[]>([]);
  const [tone, setTone] = useState<Tone>("BALANCED");
  const [change, { isLoading }] = api.useChangeMeMutation();
  const router = useRouter();
  const dark = useTheme().resolvedTheme === "dark";
  if (!me) return null;
  const done = async () => {
    if (await act(change({ uses, tone, welcomed: true }))) router.replace("/app");
  };
  const title = [`What will you use it for, ${firstName(me.user.name)}?`, "Which sky do you like to work under?", "How should answers sound?"][step];
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 py-6 sm:py-10">
      <div className="flex items-center justify-between"><Logo /><span className="flex gap-1.5" role="img" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((i) => <motion.span key={i} animate={{ width: i === step ? 28 : 8 }} className={cn("h-2 rounded-full", i <= step ? "bg-brand" : "bg-well")} />)}</span></div>
      <AnimatePresence mode="wait">
        <motion.section key={step} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }} className="my-auto py-10">
          <h1 className="display text-[2rem] sm:text-[2.5rem]">{title}</h1>
          <p className="mt-3 mb-8 text-soft">{["Pick as many as you like. The first page shows ideas for them.", "It is behind everything. You can change it under Settings.", "The same answer in three ways."][step]}</p>
          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {USES.map((u, i) => {
                const on = uses.includes(u.id);
                return (
                  <motion.button key={u.id} type="button" aria-pressed={on} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileTap={{ scale: 0.97 }} onClick={() => setUses((now) => (now.includes(u.id) ? now.filter((x) => x !== u.id) : [...now, u.id]))} className={cn("glass-strong ring-focus flex items-center gap-4 rounded-2xl p-4 text-left outline-2", on ? "outline-brand" : "outline-transparent")}>
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: u.color }}><u.icon className="size-5" aria-hidden /></span>
                    <span className="min-w-0 flex-1"><span className="block font-medium">{u.name}</span><span className="block text-[0.8125rem] text-soft">{u.about}</span></span>
                    <AnimatePresence>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="grid size-6 place-items-center rounded-full bg-brand text-brand-on"><Check className="size-3.5" /></motion.span>}</AnimatePresence>
                  </motion.button>
                );
              })}
            </div>
          )}
          {step === 1 && (
            <div role="radiogroup" aria-label="The sky" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {SKIES.map(([value, name]) => <button key={value} type="button" role="radio" aria-checked={me.prefs.sky === value} onClick={() => act(change({ sky: value }))} className={cn("glass-strong ring-focus rounded-2xl p-2 text-left outline-2", me.prefs.sky === value ? "outline-brand" : "outline-transparent")}><span className="block h-28 rounded-xl" style={{ background: skyCss(skyAt(hourOfSky(value, hourOf(new Date())), dark)) }} /><span className="block px-1 pt-2 pb-1 text-sm">{name}</span></button>)}
            </div>
          )}
          {step === 2 && (
            <div role="radiogroup" aria-label="Tone" className="grid gap-3">
              {TONES.map(([value, name, says]) => <button key={value} type="button" role="radio" aria-checked={tone === value} onClick={() => setTone(value)} className={cn("glass-strong ring-focus rounded-2xl p-5 text-left outline-2", tone === value ? "outline-brand" : "outline-transparent")}><span className="block font-medium">{name}</span><span className="mt-1 block text-soft">{says}</span></button>)}
              <p className="text-[0.8125rem] text-soft">Tone works with the Claude models. The built-in engine always answers neutrally.</p>
            </div>
          )}
        </motion.section>
      </AnimatePresence>
      <div className="flex items-center justify-between gap-3">
        {step ? <Button variant="ghost" size="lg" onClick={() => setStep(step - 1)}>Back</Button> : <Button variant="ghost" size="lg" disabled={isLoading} onClick={done}>Skip all</Button>}
        <Button size="lg" disabled={isLoading} onClick={() => (step < 2 ? setStep(step + 1) : done())}>{step < 2 ? "Next" : "Open Gloam"}</Button>
      </div>
    </main>
  );
}
