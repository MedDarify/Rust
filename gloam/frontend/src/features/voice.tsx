"use client";

import { ArrowUp, MessageSquare, Mic, PhoneOff, Square, Volume2, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { LiquidGlass } from "@/components/glass/liquid";
import { Orb, type OrbState } from "@/components/three/orb";
import type { Block } from "@/gen/views";
import { bare } from "@/lib/rich";
import { useCanListen, useListen, useLoudness, useSpeak } from "@/lib/speech";
import { NEW, useStoreState } from "@/store";
import { stopAnswer, useAsk } from "@/store/ask";
import { BlockView } from "./chat/blocks";

type Line = { who: "you" | "gloam"; text: string; block?: Block };
const SAYS: Record<OrbState, string> = { rest: "Press the microphone and ask", listen: "I am listening", think: "One moment", speak: "Speak or press stop to interrupt" };

/** A talk: listen, answer aloud, listen again, until the person hangs up. Every word is also a chat. */
export function Voice() {
  const canListen = useCanListen();
  const { talk } = useAsk();
  const { on: speaking, say, hush } = useSpeak();
  const [chatId, setChatId] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [open, setOpen] = useState(false);
  const [aloud, setAloud] = useState(true);
  const [text, setText] = useState("");
  const live = useStoreState((s) => s.ui.live[chatId ?? NEW]);
  const talking = useRef({ open, aloud, chatId });
  useEffect(() => {
    talking.current = { open, aloud, chatId };
  });
  const listen = useListen({ onDone: (t) => void send(t), onProblem: (m) => (toast.error(m), setOpen(false)) });
  const level = useLoudness(listen.on);
  const { start, stop } = listen;

  async function send(question: string) {
    if (!question.trim()) return;
    stop();
    hush();
    setText("");
    setLines((l) => [...l, { who: "you", text: question }]);
    const answer = await talk(talking.current.chatId, { text: question, voice: true, library: true }, setChatId, () => {});
    if (!answer) return;
    const words = bare(answer.text);
    setLines((l) => [...l, { who: "gloam", text: words, block: answer.parts.blocks[0] }]);
    const next = () => talking.current.open && start();
    if (talking.current.aloud) say(words, next);
    else next();
  }
  const state: OrbState = speaking ? "speak" : live ? "think" : listen.on ? "listen" : "rest";
  const end = () => {
    setOpen(false);
    stop();
    hush();
    stopAnswer(chatId ?? NEW);
  };
  const last = lines.at(-1);
  const spoken = live?.text ? bare(live.text) : listen.words || last?.text;
  const mine = !live?.text && (!!listen.words || last?.who === "you");
  const block = live ? live.blocks[0] : last?.block;
  const round = "ring-focus grid size-14 place-items-center rounded-full transition-colors [&_svg]:size-5";
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-11rem)] max-w-3xl flex-col items-center lg:min-h-[calc(100dvh-3.5rem)] lg:pt-14">
      <h1 className="sr-only">Talk to Gloam</h1>
      <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 90, damping: 14 }} className={cn("relative w-full transition-[height] duration-700", lines.length ? "h-56 sm:h-64" : "h-72 sm:h-96")}>
        <Orb state={state} level={level} className="absolute inset-0" />
      </motion.div>
      <p role="status" className="text-sm text-soft">{canListen || state !== "rest" ? SAYS[state] : "This browser can’t listen. Write below, and I will answer aloud."}</p>
      <div className="mt-6 flex w-full flex-1 flex-col items-center gap-4">
        <AnimatePresence mode="wait">
          {spoken ? (
            <motion.p key={mine ? "me" : "it"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className={cn("quiet-scroll max-h-[34dvh] overflow-y-auto text-center tracking-tight text-pretty whitespace-pre-line", spoken.length > 260 ? "text-lg leading-relaxed" : "text-2xl leading-snug sm:text-[1.75rem]", mine && "text-soft")}>{spoken}</motion.p>
          ) : (
            <motion.div key="hi" exit={{ opacity: 0 }} className="grid justify-items-center gap-2">
              {["Which regions missed their target?", "Which letters need an answer?", "What is 18% of 2,450?"].map((q) => <button key={q} type="button" onClick={() => (setOpen(true), void send(q))} className="glass-strong ring-focus rounded-full px-4 py-2 text-sm">{q}</button>)}
            </motion.div>
          )}
        </AnimatePresence>
        {block && <div className="w-full"><BlockView block={block} /></div>}
      </div>
      <form onSubmit={(e) => (e.preventDefault(), void send(text))} className="glass-strong mt-6 flex w-full max-w-md items-center gap-2 rounded-full p-1.5">
        <input aria-label="Write instead of speaking" placeholder="Or write it" value={text} onChange={(e) => setText(e.target.value)} className="h-9 min-w-0 flex-1 bg-transparent px-3.5 text-sm outline-none placeholder:text-soft" />
        <button type="submit" disabled={!text.trim() || !!live} className="ring-focus grid size-9 place-items-center rounded-full bg-brand text-brand-on disabled:opacity-40"><ArrowUp className="size-4" aria-hidden /><span className="sr-only">Send</span></button>
      </form>
      <LiquidGlass className="my-6 flex items-center gap-2 p-2">
        <button type="button" aria-pressed={!aloud} onClick={() => (setAloud(!aloud), aloud && hush())} className={cn(round, "text-soft hover:bg-well hover:text-ink")}>{aloud ? <Volume2 /> : <VolumeX />}<span className="sr-only">{aloud ? "Answer without a voice" : "Answer aloud"}</span></button>
        {state === "speak" || state === "think" ? (
          <button type="button" onClick={() => (state === "speak" ? (hush(), open && start()) : stopAnswer(chatId ?? NEW))} className={cn(round, "size-16 bg-brand text-brand-on")}><Square className="fill-current" /><span className="sr-only">Stop</span></button>
        ) : (
          <button type="button" disabled={!canListen} aria-pressed={listen.on} onClick={() => (listen.on ? (setOpen(false), stop()) : (setOpen(true), start()))} className={cn(round, "relative size-16 bg-brand text-brand-on disabled:opacity-40")}>
            {listen.on && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-brand/25" />}<Mic className="relative" /><span className="sr-only">{listen.on ? "Stop listening" : "Start talking"}</span>
          </button>
        )}
        {open ? (
          <button type="button" onClick={end} className={cn(round, "bg-bad-soft text-bad-ink")}><PhoneOff /><span className="sr-only">End the talk</span></button>
        ) : (
          <Link href={chatId ? `/app/chats/${chatId}` : "/app/chats"} className={cn(round, "text-soft hover:bg-well hover:text-ink")}><MessageSquare /><span className="sr-only">{chatId ? "Read this talk as a chat" : "Your chats"}</span></Link>
        )}
      </LiquidGlass>
      <p className="max-w-[60ch] pb-2 text-center text-xs text-soft">Your browser turns speech into text. Chrome sends the sound to Google for this. Gloam only gets the words, and saves them as a chat.</p>
    </div>
  );
}
