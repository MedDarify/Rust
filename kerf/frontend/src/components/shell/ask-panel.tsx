"use client";

import { ArrowUpRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { VanishInput } from "@/components/aceternity/vanish-input";
import { NameBars } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { share, usd } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { pageOf } from "@/lib/names";
import { readDays } from "@/lib/time";
import { messageOf } from "@/lib/problem";
import type { Answer, Area } from "@/lib/types";
import { asked, showAsk, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";

const IDEAS: [Area, string][] = [
  ["floor", "Which machines are stopped?"],
  ["production", "Which work orders are late?"],
  ["inventory", "What is running low?"],
  ["finance", "Who owes us money?"],
  ["analytics", "How is our OEE?"],
  ["sales", "How much did we ship this month?"],
  ["quality", "How much do we scrap?"],
];
/** Questions this role can get a useful answer to. */
export function useIdeas() {
  const can = useCan();
  return IDEAS.filter(([area]) => can(area)).map(([, q]) => q);
}
type Turn = { id: number; question: string; answer?: Answer; error?: string };

export function AskPanel() {
  const open = useStoreState((s) => s.ui.ask);
  const question = useStoreState((s) => s.ui.question);
  const dispatch = useStoreDispatch();
  const ideas = useIdeas();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ask, { isLoading }] = api.useAskMutation();
  const end = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  useEffect(() => void end.current?.scrollIntoView({ block: "end", behavior: "smooth" }), [turns]);

  const send = useCallback(async (text: string) => {
    const id = ++last.current;
    setTurns((t) => [...t, { id, question: text }]);
    const done = (part: Partial<Turn>) => setTurns((t) => t.map((x) => (x.id === id ? { ...x, ...part } : x)));
    try {
      done({ answer: await ask(text).unwrap() });
    } catch (e) {
      done({ error: messageOf(e) });
    }
  }, [ask]);
  // A question typed on the home page is asked here.
  useEffect(() => {
    if (!question) return;
    const t = setTimeout(() => {
      dispatch(asked());
      void send(question);
    });
    return () => clearTimeout(t);
  }, [question, dispatch, send]);

  return (
    <Sheet open={open} onOpenChange={(o) => dispatch(showAsk(o))}>
      <SheetContent className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b p-5">
          <SheetTitle className="flex items-center gap-2.5 text-lg"><span aria-hidden className="grid size-8 place-items-center rounded-full bg-lime text-[#1b1b17]"><Sparkles className="size-4" /></span>Ask Kerf</SheetTitle>
          <SheetDescription>Answers come from the live numbers. It looks for key words and never guesses.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-5" aria-live="polite">
          {turns.length === 0 ? (
            <div className="grid justify-items-start gap-2">
              <p className="mb-1 text-sm text-soft">Try one of these</p>
              {ideas.map((q) => <Button key={q} variant="secondary" size="lg" className="h-auto min-h-10 py-2 text-left whitespace-normal" onClick={() => send(q)}>{q}</Button>)}
            </div>
          ) : (
            <ol className="grid gap-6">
              {turns.map((t) => (
                <li key={t.id} className="grid gap-3">
                  <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-bar px-4 py-2.5 text-sm text-white">{t.question}</p>
                  {t.error ? <p role="alert" className="text-sm text-bad-ink">{t.error}</p> : !t.answer ? <p className="text-sm text-soft">Looking it up…</p> : <Reply answer={t.answer} close={() => dispatch(showAsk(false))} />}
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

function Reply({ answer, close }: { answer: Answer; close: () => void }) {
  // Shares of one are percentages, whole numbers are cents.
  const text = (v: number) => (v <= 1 ? share(v) : usd(v));
  return (
    <div className="grid gap-3 text-sm">
      <p className="leading-relaxed">{answer.text}</p>
      {answer.figures.length > 1 && <div className="rounded-xl bg-muted p-4"><NameBars rows={answer.figures.map((f) => ({ name: f.label, value: f.value, text: text(f.value) }))} total={answer.figures.every((f) => f.value <= 1) ? 1 : undefined} /></div>}
      {answer.links.length > 0 && (
        <ul className="grid gap-1">
          {answer.links.map((l) => <li key={l.kind + l.id}><Link href={pageOf(l)} onClick={close} className="ring-focus flex items-center gap-2 rounded-lg bg-muted px-3 py-2 hover:bg-well"><span className="min-w-0 truncate font-medium">{l.title}</span><span className="ml-auto shrink-0 text-xs text-soft">{readDays(l.note)}</span><ArrowUpRight className="size-4 shrink-0 text-soft" aria-hidden /></Link></li>)}
        </ul>
      )}
    </div>
  );
}
