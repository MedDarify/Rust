"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { VanishInput } from "@/components/aceternity/vanish-input";
import { Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useCan } from "@/lib/hooks";
import { messageOf } from "@/lib/problem";
import type { Answer, Area } from "@/lib/types";
import { showAsk, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";

const IDEAS: [Area, string][] = [
  ["flow", "How many beds are free?"],
  ["schedule", "How long is the wait today?"],
  ["claims", "Which claims are denied?"],
  ["staff", "Which wards are short of nurses?"],
  ["clinical", "Which lab results need a signature?"],
  ["claims", "How much did we collect today?"],
  ["schedule", "How many visits are there tomorrow?"],
  ["schedule", "Which doctors are free?"],
];
type Turn = { id: number; question: string; answer?: Answer; error?: string };

export function AskPanel() {
  const open = useStoreState((s) => s.ui.ask);
  const dispatch = useStoreDispatch();
  const can = useCan();
  const ideas = IDEAS.filter(([area]) => can(area)).map(([, q]) => q);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ask, { isLoading }] = api.useAskMutation();
  const end = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  useEffect(() => void end.current?.scrollIntoView({ block: "end", behavior: "smooth" }), [turns]);

  async function send(question: string) {
    const id = ++last.current;
    setTurns((t) => [...t, { id, question }]);
    const done = (part: Partial<Turn>) => setTurns((t) => t.map((x) => (x.id === id ? { ...x, ...part } : x)));
    try {
      done({ answer: await ask(question).unwrap() });
    } catch (e) {
      done({ error: messageOf(e) });
    }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => dispatch(showAsk(o))}>
      <SheetContent className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b p-5">
          <SheetTitle className="flex items-center gap-2.5 text-lg"><span aria-hidden className="glow grid size-8 place-items-center rounded-full text-white"><Sparkles className="size-4" /></span>Ask Wardline</SheetTitle>
          <SheetDescription>Answers come from the live numbers. It looks for key words and never guesses.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-5" aria-live="polite">
          {turns.length === 0 ? (
            <div className="grid justify-items-start gap-2">
              <p className="mb-1 text-sm text-soft">Try one of these</p>
              {ideas.slice(0, 6).map((q) => <Button key={q} variant="secondary" size="lg" className="h-auto min-h-10 py-2 text-left whitespace-normal" onClick={() => send(q)}>{q}</Button>)}
            </div>
          ) : (
            <ol className="grid gap-6">
              {turns.map((t) => (
                <li key={t.id} className="grid gap-3">
                  <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-bar px-4 py-2.5 text-sm text-white">{t.question}</p>
                  {t.error ? <p role="alert" className="text-sm text-bad-ink">{t.error}</p> : !t.answer ? <p className="text-sm text-soft">Looking it up…</p> : (
                    <div className="grid gap-3 text-sm">
                      <p className="leading-relaxed">{t.answer.text}</p>
                      {t.answer.rows.length > 0 && (
                        <ul className="rounded-xl bg-muted px-3.5">
                          {t.answer.rows.map((r, i) => (
                            <li key={i} className="flex justify-between gap-4 border-b py-2 last:border-0">
                              {r.href ? <Link href={r.href} onClick={() => dispatch(showAsk(false))} className="ring-focus min-w-0 rounded-sm underline decoration-quiet underline-offset-4 hover:decoration-ink">{r.label}</Link> : <span className="min-w-0">{r.label}</span>}
                              <span className="figure shrink-0 font-medium">{r.value}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {t.answer.sources.map((s) => <Tag key={s}>{s}</Tag>)}
                        {t.answer.link && <Button variant="outline" size="sm" nativeButton={false} render={<Link href={t.answer.link.href} onClick={() => dispatch(showAsk(false))} />}>{t.answer.link.label}<ArrowRight /></Button>}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          <div ref={end} />
        </div>
        <div className="border-t p-4"><VanishInput label="Your question" placeholders={ideas} onSend={send} disabled={isLoading} /></div>
      </SheetContent>
    </Sheet>
  );
}
