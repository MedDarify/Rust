"use client";

import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { HelperMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import type { VisitorTalk } from "@/gen/views";
import { act } from "@/lib/act";
import { api } from "@/store/api";

/** Links become links. Everything else stays text. */
export function Words({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/[^\s]+)/).map((p, i) => (i % 2 ? <a key={i} href={p} className="font-medium underline underline-offset-2">{p.replace(/^https?:\/\//, "").replace(/^(.{28}).+$/, "$1…")}</a> : p))}</>;
}
export const Dots = () => <span role="status" className="inline-flex gap-1 rounded-2xl rounded-bl-md bg-moss-soft px-4 py-3.5"><span className="sr-only">Is writing</span>{[0, 1, 2].map((i) => <span key={i} aria-hidden className="size-1.5 animate-dot rounded-full bg-moss" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>;

/** What a customer sees of a conversation: their own words on the right, the helper on the left. */
export function Bubbles({ talk, owner, className }: { talk: Pick<VisitorTalk, "lines" | "typing">; owner?: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const n = talk.lines.length + Number(talk.typing);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [n]);
  return (
    <div ref={box} className={cn("quiet-scroll grid content-start gap-2 overflow-y-auto", className)} aria-live="polite">
      <AnimatePresence initial={false}>
        {talk.lines.map((l, i) => {
          const mine = l.who === "PERSON";
          const first = !mine && talk.lines[i - 1]?.who !== l.who;
          return (
            <motion.div key={i} initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 34 }} className={cn("flex items-end gap-2", mine && "justify-end")}>
              {!mine && <HelperMark className={cn("size-7", !first && "invisible", l.who === "OWNER" && "bg-moss")} />}
              <p className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-[0.9375rem] break-words whitespace-pre-line", mine ? "rounded-br-md bg-pine text-white" : "rounded-bl-md bg-moss-soft")}>{l.who === "OWNER" && first && <span className="block text-xs font-medium text-moss-ink">{owner ?? "The owner"}</span>}<Words text={l.text} /></p>
            </motion.div>
          );
        })}
      </AnimatePresence>
      {talk.typing && <div className="flex items-end gap-2"><HelperMark className="size-7" /><Dots /></div>}
    </div>
  );
}

export function Composer({ send, placeholder, disabled, className }: { send: (text: string) => Promise<unknown>; placeholder: string; disabled?: boolean; className?: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const say = text.trim();
    if (!say || busy) return;
    setBusy(true);
    setText("");
    if ((await send(say)) === false) setText(say);
    setBusy(false);
  };
  return (
    <form className={cn("flex items-center gap-2", className)} onSubmit={(e) => (e.preventDefault(), void go())}>
      <input aria-label={placeholder} placeholder={placeholder} value={text} maxLength={1000} disabled={disabled} onChange={(e) => setText(e.target.value)} className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-sheet px-3.5 text-[0.9375rem] outline-none placeholder:text-soft focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60" />
      <Button type="submit" size="icon-lg" aria-label="Send" disabled={!text.trim() || disabled}><ArrowUp /></Button>
    </form>
  );
}

/** A live conversation from the side of the customer. */
export function TalkBox({ token, owner, placeholder = "Write something", className }: { token: string; owner?: string; placeholder?: string; className?: string }) {
  const { data } = api.useVisitorTalkQuery(token);
  const [say] = api.useVisitorSayMutation();
  if (!data) return <div className={cn("grid", className)} />;
  return (
    <div className={cn("flex min-h-0 flex-col gap-4", className)}>
      <Bubbles talk={data} owner={owner} className="min-h-0 flex-1" />
      {data.live ? <Composer placeholder={placeholder} send={(text) => act(say({ token, text }))} /> : <p className="rounded-xl bg-panel p-3 text-center text-sm text-soft">This conversation is over.</p>}
    </div>
  );
}
