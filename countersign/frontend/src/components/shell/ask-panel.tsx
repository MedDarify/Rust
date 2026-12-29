"use client";

import { ArrowUp, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/art/logo";
import { ProductArt } from "@/components/art/product-art";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { usdRound } from "@/lib/format";
import type { Answer } from "@/lib/types";

type Turn = { id: number; question: string; answer?: Answer; error?: string };
const START = ["How are sales this week?", "What runs out next?", "What needs my signature?", "Compare my channels", "Why do people ask for refunds?"];
const COLORS = ["var(--stock)", "var(--pricing)", "var(--care)", "var(--risk)", "var(--catalog)"];

function Reply({ a, onAsk, onGo, last }: { a: Answer; onAsk: (q: string) => void; onGo: () => void; last: boolean }) {
  const sum = a.parts.reduce((s, p) => s + p[1], 0);
  return (
    <div className="grid gap-3">
      <p>{a.text}</p>
      {a.stats.length > 0 && <dl className="flex flex-wrap gap-x-8 gap-y-2 rounded-lg bg-muted px-4 py-3">{a.stats.map(([k, v]) => <div key={k}><dt className="text-xs text-soft">{k}</dt><dd className="numeral text-xl leading-7">{v}</dd></div>)}</dl>}
      {sum > 0 && (
        <div className="rounded-lg bg-muted p-4">
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>{a.parts.map(([k, v], i) => <span key={k} style={{ width: `${(v / sum) * 100}%`, background: COLORS[i % COLORS.length] }} />)}</div>
          <ul className="mt-2 grid gap-1 text-sm">{a.parts.map(([k, v], i) => <li key={k} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{k}<span className="figure ml-auto font-medium">{usdRound(v)}</span></li>)}</ul>
        </div>
      )}
      {a.rows.length > 0 && (
        <ul className="rounded-lg border">
          {a.rows.map((r) => {
            const line = (
              <>
                {r.art && <ProductArt art={r.art[0]} tint={r.art[1]} className="size-8" />}
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{r.title}</span><span className="block truncate text-xs text-soft">{r.sub}</span></span>
                <span className="figure text-sm font-medium">{r.value}</span>
              </>
            );
            return (
              <li key={r.title} className="border-b last:border-0">
                {r.link ? <Link href={r.link} onClick={onGo} className="flex items-center gap-2.5 px-3 py-2 outline-none hover:bg-muted focus-visible:bg-muted">{line}</Link> : <div className="flex items-center gap-2.5 px-3 py-2">{line}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {a.sources.length > 0 && <p className="text-xs text-soft">From: {a.sources.join(", ")}</p>}
      {a.action && <div><Button variant="outline" nativeButton={false} render={<Link href={a.action[1]} onClick={onGo} />}>{a.action[0]}</Button></div>}
      {last && a.next.length > 0 && <Prompts list={a.next} onAsk={onAsk} />}
    </div>
  );
}

function Prompts({ list, onAsk }: { list: string[]; onAsk: (q: string) => void }) {
  return <div className="flex flex-wrap gap-1.5">{list.map((q) => <button key={q} type="button" onClick={() => onAsk(q)} className="rounded-full border bg-sheet px-3.5 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">{q}</button>)}</div>;
}

/** A conversation with the store's own numbers. */
export function AskPanel({ open, question, onClose }: { open: boolean; question?: string; onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const next = useRef(1);
  const ask = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    const id = next.current++;
    setText("");
    setTurns((t) => [...t, { id, question: q }]);
    const put = (patch: Partial<Turn>) => setTurns((t) => t.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    try {
      put({ answer: await api<Answer>("/ask", "POST", { question: q }) });
    } catch (e) {
      put({ error: (e as Error).message });
    }
  }, []);
  const asked = useRef<string>(undefined);
  useEffect(() => {
    if (open && question && asked.current !== question) {
      asked.current = question;
      // The question comes from the finder, outside this panel.
      void ask(question);
    }
    if (!open) asked.current = undefined;
  }, [open, question, ask]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns]);
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 outline-none data-[side=right]:w-full data-[side=right]:sm:inset-y-3 data-[side=right]:sm:right-3 data-[side=right]:sm:h-auto data-[side=right]:sm:max-w-md data-[side=right]:sm:rounded-xl data-[side=right]:sm:border-0">
        <SheetHeader className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-0 border-b pr-12"><LogoMark className="row-span-2 size-10" />
          <SheetTitle className="font-semibold">Ask about your store</SheetTitle>
          <SheetDescription>Answers come straight from your orders, stock and channels.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4" aria-live="polite">
          {turns.length === 0 && <><p className="mb-3 font-medium">Try one of these</p><Prompts list={START} onAsk={ask} /></>}
          <div className="grid gap-6">
            {turns.map((t, i) => (
              <div key={t.id} className="grid gap-3">
                <p className="ml-auto max-w-[85%] rounded-xl rounded-br-sm bg-brand-soft px-4 py-2.5">{t.question}</p>
                {t.answer ? <Reply a={t.answer} onAsk={ask} onGo={onClose} last={i === turns.length - 1} /> : t.error ? <p role="alert" className="text-bad-ink">{t.error}</p> : <p className="animate-pulse text-soft">Reading your numbers</p>}
              </div>
            ))}
          </div>
          <div ref={end} />
        </div>
        <form className="flex items-end gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
          <textarea
            aria-label="Your question"
            rows={1}
            maxLength={500}
            value={text}
            placeholder="Ask a question"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(text); } }}
            className="field-sizing-content max-h-32 min-h-10 flex-1 resize-none rounded-[1.25rem] border border-input bg-sheet px-4 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
          {turns.length > 0 && <Button type="button" variant="ghost" size="icon-lg" aria-label="Start over" onClick={() => setTurns([])}><RotateCcw /></Button>}
          <Button type="submit" size="icon-lg" aria-label="Ask" disabled={!text.trim()}><ArrowUp /></Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
