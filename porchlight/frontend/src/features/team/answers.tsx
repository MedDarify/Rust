"use client";

import { Check, CircleHelp, Eye, MessageCircleMore, MoonStar, PenLine, ScrollText, ShieldCheck, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Blocks, Card, Empty, Load, PageHead } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AnswerView } from "@/gen/views";
import { act } from "@/lib/act";
import { firstName, list, plural } from "@/lib/format";
import { CHANNELS } from "@/lib/names";
import { ago } from "@/lib/time";
import { api } from "@/store/api";

/** One new question after the other. No helper uses an answer before somebody said yes to it. */
export function Approve() {
  const q = api.useAnswersQuery();
  const [picked, pick] = useState<string | null>(null);
  // How many there were when the page was opened. Finished ones stay in the progress line.
  const [done, setDone] = useState(0);
  return (
    <Blocks>
      <PageHead back={{ href: "/app/team", name: "My AI team" }} title="Check and approve" note="Your customers asked something new. Nothing is used until you say yes." />
      <Load q={q} rows={2} height="h-64">
        {({ waiting, approved }) => {
          const now = waiting.find((a) => a.id === picked) ?? waiting[0];
          const rest = waiting.filter((a) => a !== now);
          return (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="grid content-start gap-4">
                {now ? (
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div key={now.id} initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
                      <Question answer={now} at={done + 1} of={done + waiting.length} next={() => (setDone(done + 1), pick(null))} />
                    </motion.div>
                  </AnimatePresence>
                ) : (
                  <Card><Empty icon={Check} title={done ? "All done, thank you" : "No new questions"} className="py-16" action={<Button variant="outline" nativeButton={false} render={<Link href="/app/team" />}>Back to my AI team</Button>}>Your helpers know what to say. When a customer asks something new, it shows up here.</Empty></Card>
                )}
                {rest.length > 0 && (
                  <Card title="After this one">
                    <ul className="grid">{rest.map((a) => <li key={a.id} className="flex items-center gap-4 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.question}</span><span className="block truncate text-sm text-soft">{a.text ? `“${a.text}”` : "Your AI found nothing about it"}</span></span><span className="text-sm text-soft max-sm:hidden">Asked by {plural(a.askers.length, "person", "people")}</span><Button variant="soft" size="sm" onClick={() => pick(a.id)}>Open</Button></li>)}</ul>
                  </Card>
                )}
              </div>
              <div className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
                {now && (
                  <Card title="Who asked this" note={plural(now.askers.length, "person", "people")}>
                    <ul className="grid">{now.askers.map((p, i) => {
                      const row = <><Face face={p.personId ? p.face : null} /><span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block text-sm text-soft">{CHANNELS[p.channel].name}, {ago(p.at)}</span></span></>;
                      return <li key={i} className="border-b py-2.5 first:pt-0 last:border-0 last:pb-0">{p.personId ? <Link href={`/app/people/${p.personId}`} className="ring-focus flex items-center gap-2.5 rounded-lg">{row}</Link> : <span className="flex items-center gap-2.5">{row}</span>}</li>;
                    })}</ul>
                  </Card>
                )}
                <Card night>
                  <div className="flex items-center gap-2.5"><span aria-hidden className="grid size-9 place-items-center rounded-lg bg-pine-lift"><ShieldCheck className="size-[1.125rem]" /></span><div><h2 className="font-semibold">{plural(approved.length, "answer")} approved</h2><p className="text-sm text-pine-soft">Your AI only uses these.</p></div></div>
                  <Button variant="lift" nativeButton={false} render={<Link href="/app/team/knowledge?show=answers" />}><Eye />See them all</Button>
                </Card>
              </div>
            </div>
          );
        }}
      </Load>
    </Blocks>
  );
}

function Question({ answer: a, at, of, next }: { answer: AnswerView; at: number; of: number; next: () => void }) {
  const [write, setWrite] = useState(!a.text);
  const [text, setText] = useState(a.text);
  const [tell, setTell] = useState(true);
  const [change, { isLoading }] = api.useChangeAnswerMutation();
  const field = useRef<HTMLTextAreaElement>(null);
  const names = a.askers.filter((p) => p.personId).map((p) => firstName(p.name));
  useEffect(() => {
    if (write && a.text) field.current?.focus();
  }, [write, a.text]);
  const say = async (state: "APPROVED" | "REFUSED") => {
    const ok = await act(change({ id: a.id, state, ...(state === "APPROVED" && { text: text.trim(), tell }) }), state === "REFUSED" ? "Not used. Your team keeps handing this question to you." : tell && names.length ? `Your team knows it now, and ${names.length > 2 ? plural(names.length, "person gets", "people get") : `${list(names)} ${names.length === 1 ? "gets" : "get"}`} the answer.` : "Your team knows it now.");
    if (ok) next();
  };
  return (
    <Card>
      <div className="flex items-center gap-2.5"><span className="figure text-sm text-soft">{at} of {of}</span><span aria-hidden className="flex flex-1 gap-1">{Array.from({ length: of }, (_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors duration-500", i < at ? "bg-moss" : "bg-well")} />)}</span></div>
      <div className="flex items-center gap-4"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-warn-soft text-warn"><CircleHelp className="size-5" /></span><div><p className="text-sm text-soft">Customers ask</p><h2 className="text-xl leading-tight font-semibold tracking-[-0.015em]">{a.question}</h2></div></div>
      <div className="grid gap-2 rounded-xl bg-panel p-4"><p className="text-sm text-soft">What they really {a.quotes.length > 1 ? "asked" : "said"}</p><ul className="grid gap-2">{a.quotes.map((x) => <li key={x} className="flex gap-2 text-[0.9375rem]"><MessageCircleMore aria-hidden className="mt-1 size-4 shrink-0 text-soft" />“{x}”</li>)}</ul></div>
      <div className="grid gap-2 rounded-xl bg-moss-soft p-4">
        <p className="flex items-center gap-2 text-sm font-medium text-moss-ink">{write ? <PenLine aria-hidden className="size-4" /> : <Sparkles aria-hidden className="size-4" />}{write ? "Your AI will say" : "Your AI would like to say"}</p>
        {write ? <Textarea ref={field} aria-label="The answer" value={text} maxLength={800} placeholder="Your AI found nothing about it. Write the answer in your own words." onChange={(e) => setText(e.target.value)} className="min-h-24 bg-sheet text-base" /> : <p className="text-[1.0625rem] leading-snug font-semibold">{text}</p>}
      </div>
      {a.source && <p className="flex items-center gap-2.5 text-sm"><span aria-hidden className="grid size-8 place-items-center rounded-lg bg-well text-soft"><ScrollText className="size-4" /></span><span><span className="block text-xs text-soft">Where your AI found this</span>{a.source}</span></p>}
      {names.length > 0 && <Label className="flex items-center gap-2.5 font-normal"><Checkbox checked={tell} onCheckedChange={setTell} />Send the answer to {names.length > 2 ? `all ${names.length} people who asked` : list(names)} too</Label>}
      <div className="grid gap-2 sm:grid-cols-3">
        <Button size="lg" disabled={isLoading || !text.trim()} onClick={() => void say("APPROVED")}><Check />Yes, use this answer</Button>
        <Button size="lg" variant="outline" disabled={write} onClick={() => setWrite(true)}><PenLine />Change the words</Button>
        <Button size="lg" variant="outline" disabled={isLoading} onClick={() => void say("REFUSED")}><X />Don’t use it</Button>
      </div>
      <p className="flex items-center gap-2 text-xs text-soft"><MoonStar aria-hidden className="size-3.5" />Until then your helpers say “I will check with the team”.</p>
    </Card>
  );
}
