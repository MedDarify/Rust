"use client";

import { Clock4, Mail, MapPin, MessageCircle, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Dot, Failed, Loading } from "@/components/shared/bits";
import { AreaField, errorOf, otherError, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { HelperMark, LogoMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import type { Hours } from "@/gen/views";
import { act } from "@/lib/act";
import { hoursText } from "@/lib/shop";
import { useCanListen, useListen, useSpeak } from "@/lib/speech";
import { lengthText, minuteOf, setZone, today, weekdayOf } from "@/lib/time";
import { api, type VisitorShop } from "@/store/api";
import { Bubbles, Composer, TalkBox } from "../visitor/talk-box";

const WAYS = [{ id: "chat", name: "Chat", icon: MessageCircle }, { id: "call", name: "Call", icon: Phone }, { id: "letter", name: "Letter", icon: Mail }] as const;
type Way = (typeof WAYS)[number]["id"];
const isOpen = (hours: Hours) => {
  const h = hours[weekdayOf(today())];
  const now = minuteOf(Date.now());
  return !!h && now >= h.from && now < h.to;
};

/** What a customer sees: chat, call or write, at any hour. */
export function PublicChat() {
  const q = api.useVisitorShopQuery();
  const [way, setWay] = useState<Way>("chat");
  if (q.data) setZone(q.data.timezone);
  const s = q.data;
  return (
    <div className="mx-auto grid min-h-dvh max-w-5xl content-center gap-4 p-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {q.error ? <div className="lg:col-span-2"><Failed error={q.error} retry={q.refetch} home={false} /></div> : !s ? <div className="lg:col-span-2"><Loading rows={1} height="h-[36rem]" /></div> : (
        <>
          <About shop={s} />
          <main className="card flex h-[36rem] max-h-[calc(100dvh-2rem)] flex-col gap-4 p-4">
            {s.paused ? <Closed shop={s} /> : (
              <>
                <div role="tablist" aria-label="How would you like to talk?" className="grid grid-cols-3 gap-0.5 rounded-xl bg-well p-0.5">{WAYS.map((w) => <button key={w.id} type="button" role="tab" aria-selected={way === w.id} onClick={() => setWay(w.id)} className={cn("relative flex h-10 items-center justify-center gap-2 rounded-[0.625rem] text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50", way === w.id ? "text-ink" : "text-soft")}>{way === w.id && <motion.span layoutId="way" transition={{ type: "spring", stiffness: 480, damping: 38 }} className="absolute inset-0 rounded-[0.625rem] bg-sheet shadow-sm dark:bg-white/14" />}<w.icon className="relative size-4" /><span className="relative">{w.name}</span></button>)}</div>
                {way === "chat" ? <Chat shop={s} /> : way === "call" ? <Call shop={s} /> : <Letter shop={s} />}
              </>
            )}
          </main>
        </>
      )}
    </div>
  );
}

function About({ shop: s }: { shop: VisitorShop }) {
  const open = isOpen(s.hours);
  return (
    <aside className="night flex flex-col gap-4 p-4 sm:p-8">
      <LogoMark on={!s.paused} className="size-12" />
      <div className="mt-auto grid gap-2"><h1 className="display text-[2rem]">{s.name}</h1><p className="text-pine-soft">{s.about}</p></div>
      <p className="flex w-fit items-center gap-2 rounded-lg bg-pine-lift px-3 py-1.5 text-sm font-medium"><Dot on={open} className={open ? "bg-lamp" : "bg-white/40"} />{open ? "The shop is open" : s.paused ? "The shop is closed" : "The shop is closed, but the light is on"}</p>
      <ul className="grid gap-2 text-sm text-pine-soft">
        <li className="flex gap-2"><Clock4 aria-hidden className="mt-0.5 size-4 shrink-0" />{hoursText(s.hours)}</li>
        {s.address && <li className="flex gap-2"><MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />{s.address}</li>}
        {s.phone && <li className="flex gap-2"><Phone aria-hidden className="mt-0.5 size-4 shrink-0" />{s.phone}</li>}
      </ul>
    </aside>
  );
}
const Closed = ({ shop: s }: { shop: VisitorShop }) => <div className="m-auto grid max-w-xs justify-items-center gap-4 text-center"><LogoMark on={false} className="size-14" /><div><h2 className="text-lg font-semibold">The lights are out</h2><p className="mt-1 text-soft">{s.owner} and the team have a break. {s.phone && `Try again later, or call ${s.phone}.`}</p></div></div>;

/** Keeps the conversation when the page is loaded again. */
function useToken(name: string) {
  const [token, set] = useState(() => (typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(name)));
  return [token, (t: string | null) => (t ? sessionStorage.setItem(name, t) : sessionStorage.removeItem(name), set(t))] as const;
}

const ASK = ["I need a new lawn in the back yard", "Do you build patios?", "Do you take credit cards?", "Can somebody call me back?"];
function Chat({ shop: s }: { shop: VisitorShop }) {
  const [token, setToken] = useToken("porchlight-chat");
  const [start] = api.useStartTalkMutation();
  const { data, error } = api.useVisitorTalkQuery(token ?? "", { skip: !token });
  const begin = async (text: string) => {
    try {
      setToken((await start({ channel: "CHAT", text }).unwrap()).token);
    } catch (e) {
      return act({ unwrap: () => Promise.reject(e as Error) });
    }
  };
  if (token && !error) return (
    <>
      <TalkBox token={token} owner={s.owner} placeholder="Write a message" className="min-h-0 flex-1" />
      {data && !data.live && <Button variant="outline" size="lg" onClick={() => setToken(null)}>Start a new conversation</Button>}
    </>
  );
  return (
    <>
      <div className="my-auto grid justify-items-center gap-4 text-center">
        <HelperMark className="size-14" />
        <div><h2 className="text-lg font-semibold">What can we do for you?</h2><p className="mx-auto mt-1 max-w-sm text-soft">You talk to an AI helper. It answers at once, and {s.owner} reads along.</p></div>
        <div className="flex flex-wrap justify-center gap-2">{ASK.map((q) => <Button key={q} variant="soft" size="sm" onClick={() => void begin(q)}>{q}</Button>)}</div>
      </div>
      <Composer placeholder="Write a message" send={begin} />
    </>
  );
}

/** A phone call in the browser: it listens, the helper answers aloud. Without a microphone one can type. */
function Call({ shop: s }: { shop: VisitorShop }) {
  const [token, setToken] = useState<string | null>(null);
  const [start, { isLoading }] = api.useStartTalkMutation();
  if (token) return <OnCall key={token} token={token} shop={s} again={() => setToken(null)} />;
  return (
    <div className="m-auto grid max-w-sm justify-items-center gap-4 text-center">
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-moss-soft text-moss"><Phone className="size-7" /></span>
      <div><h2 className="text-lg font-semibold">Call {s.name} from here</h2><p className="mt-1 text-soft">Your browser asks for the microphone. You speak, and the AI helper answers aloud. Nothing is recorded, only the words are written down.</p></div>
      <Button size="lg" disabled={isLoading} onClick={async () => { const r = await start({ channel: "PHONE" }); if (r.data) setToken(r.data.token); }}><Phone />Start the call</Button>
    </div>
  );
}
function OnCall({ token, shop: s, again }: { token: string; shop: VisitorShop; again: () => void }) {
  const { data: talk } = api.useVisitorTalkQuery(token);
  const [say] = api.useVisitorSayMutation();
  const [end] = api.useVisitorEndMutation();
  const [problem, setProblem] = useState("");
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const can = useCanListen();
  const voice = useSpeak();
  const ear = useListen({ onDone: (text) => text && void act(say({ token, text })), onProblem: (m) => (setProblem(m), setMuted(true)) });
  const live = talk?.live ?? true;
  const spoken = useRef(0);
  const last = talk?.lines.at(-1);
  const n = talk?.lines.length ?? 0;
  const listen = () => can && !muted && ear.start();
  const next = useRef(listen);
  useEffect(() => {
    next.current = listen;
  });
  useEffect(() => {
    if (!last || last.who === "PERSON" || spoken.current >= n) return;
    spoken.current = n;
    voice.say(last.text.replace(/https?:\/\/\S+/g, "the link in your message"), () => next.current());
  }, [n, last, voice]);
  // The browser stops listening after a silence. As long as it is the caller's turn, it listens again.
  useEffect(() => {
    if (ear.on || voice.on || muted || !live || talk?.typing) return;
    const t = setTimeout(() => next.current(), 600);
    return () => clearTimeout(t);
  }, [ear.on, voice.on, muted, live, talk?.typing]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setSeconds((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [live]);
  const { stop } = ear;
  useEffect(() => {
    if (!live) stop();
  }, [live, stop]);
  const state = !live ? "The call is over" : voice.on ? "Speaks" : talk?.typing ? "Thinks" : ear.on ? "Listens to you" : muted || !can ? "Type what you want to say" : "One moment";
  return (
    <>
      <div className="flex items-center gap-4 rounded-xl bg-pine p-4 text-white">
        <span aria-hidden className="relative grid size-11 place-items-center">{live && (voice.on || ear.on) && <motion.span animate={{ scale: [1, 1.5], opacity: [0.5, 0] }} transition={{ repeat: Infinity, duration: 1.4 }} className={cn("absolute inset-0 rounded-full", voice.on ? "bg-lamp" : "bg-white")} />}<HelperMark className="relative size-11 bg-pine-lift" /></span>
        <div className="min-w-0 flex-1"><p className="font-semibold">{state}</p><p className="truncate text-sm text-pine-soft">{ear.words || <span className="figure">{lengthText(seconds)}</span>}</p></div>
        {live && can && <Button variant="lift" size="icon-lg" aria-pressed={muted} aria-label={muted ? "Turn the microphone on" : "Turn the microphone off"} onClick={() => { if (muted) setProblem(""); else ear.stop(); setMuted(!muted); }}>{muted ? <MicOff /> : <Mic />}</Button>}
        {live && <Button size="icon-lg" aria-label="Hang up" className="bg-bad text-white hover:bg-bad/85" onClick={() => { voice.hush(); ear.stop(); void end(token); }}><PhoneOff /></Button>}
      </div>
      {problem && <p role="status" className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink">{problem} You can also type.</p>}
      <Bubbles className="min-h-0 flex-1" talk={{ typing: !!talk?.typing, lines: talk?.lines ?? [] }} owner={s.owner} />
      {live ? <Composer placeholder="Or type it here" send={(text) => (voice.hush(), act(say({ token, text })))} /> : <Button variant="outline" size="lg" onClick={again}>Call again</Button>}
    </>
  );
}

function Letter({ shop: s }: { shop: VisitorShop }) {
  const [token, setToken] = useToken("porchlight-letter");
  const [write, { isLoading, error }] = api.useWriteLetterMutation();
  const { values, text } = useForm({ name: "", email: "", subject: "", text: "" });
  const e = (f: string) => errorOf(error, f);
  if (token) return <><TalkBox token={token} owner={s.owner} placeholder="Write back" className="min-h-0 flex-1" /><Button variant="outline" size="lg" onClick={() => setToken(null)}>Write a new letter</Button></>;
  return (
    <form noValidate className="quiet-scroll grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-1 sm:grid-cols-2" onSubmit={async (x) => { x.preventDefault(); const r = await write(values); if (r.data) setToken(r.data.token); }}>
      <TextField label="Your name" autoComplete="name" error={e("name")} {...text("name")} />
      <TextField label="Your email" type="email" autoComplete="email" error={e("email")} {...text("email")} />
      <TextField label="What is it about?" className="sm:col-span-2" error={e("subject")} {...text("subject")} />
      <AreaField label="Your letter" className="sm:col-span-2" error={e("text")} {...text("text")} />
      {otherError(error, Object.keys(values)) && <p role="alert" className="text-sm text-destructive sm:col-span-2">{otherError(error, Object.keys(values))}</p>}
      <SubmitButton busy={isLoading} className="w-full sm:col-span-2">Send the letter</SubmitButton>
    </form>
  );
}
