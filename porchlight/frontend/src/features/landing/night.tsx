"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion } from "motion/react";
import { useRef, useState } from "react";
import { cn } from "cn";
import { KindMark, Tag } from "@/components/shared/bits";
import { LogoMark } from "@/components/shell/logo";
import { useMedia } from "@/lib/hooks";
import { CHANNELS, HELPERS, type Kind, OUTCOMES, type Tone } from "@/lib/names";
import { minuteText } from "@/lib/time";

type Event = { at: number; kind: Pick<Kind, "icon" | "color" | "soft"> | null; title: string; asks: string; says: string; end: [string, Tone] };
const at = (hour: number, minute = 0) => (hour < 17 ? hour + 24 : hour) * 60 + minute;
/** From five in the afternoon until nine in the morning. */
export const NIGHT: Event[] = [
  { at: at(17), kind: null, title: "Nora locks the door", asks: "", says: "She goes home. The phone, the website and the mail stay open.", end: ["The light is on", "good"] },
  { at: at(19, 42), kind: CHANNELS.PHONE, title: "Somebody calls", asks: "I need a new lawn in the back yard.", says: "We can do that. Does Thursday at 10 suit you for a first look?", end: [OUTCOMES.BOOKED.name, OUTCOMES.BOOKED.tone] },
  { at: at(21, 15), kind: CHANNELS.CHAT, title: "A visitor on the website asks", asks: "Do you build patios?", says: "Yes, in stone and in wood. Would you like somebody to come and look?", end: [OUTCOMES.ANSWERED.name, OUTCOMES.ANSWERED.tone] },
  { at: at(2, 8), kind: CHANNELS.EMAIL, title: "The hotel writes after the storm", asks: "Our hedge came down. How soon can you be here?", says: "Tomorrow at 2 PM, or Friday at 9 AM. Which one is better?", end: [OUTCOMES.BOOKED.name, OUTCOMES.BOOKED.tone] },
  { at: at(6, 20), kind: CHANNELS.PHONE, title: "An early bird has a question", asks: "I want to talk to a person about my bill.", says: "Of course. I’ll ask Nora to call you this morning.", end: ["Handed to Nora", OUTCOMES.HANDED.tone] },
  { at: at(9), kind: HELPERS.reminders, title: "The first text goes out", asks: "Yes, see you then.", says: "Hi Tara, we visit you today at 2 PM. Does it still suit you?", end: ["Visit confirmed", "good"] },
];
/** Every event gets the same piece of the way, whatever the clock says between them. */
export function timeAt(way: number) {
  const x = Math.min(Math.max(way, 0), 1) * NIGHT.length;
  const i = Math.min(Math.floor(x), NIGHT.length - 1);
  const next = NIGHT[i + 1];
  // The clock stands still while one reads, and runs to the next event at the end of a piece.
  const run = Math.max(0, (x - i - 0.55) / 0.45);
  return { i, minute: Math.round(NIGHT[i].at + (next ? (next.at - NIGHT[i].at) * run : 0)) % 1440 };
}

export function Night() {
  const moves = useMedia("(min-width: 1024px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)");
  const box = useRef<HTMLElement>(null);
  const clock = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const [active, setActive] = useState(0);
  useGSAP(() => {
    if (!moves) return;
    gsap.registerPlugin(ScrollTrigger);
    const line = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: box.current, start: "top top+=16", end: "bottom bottom-=16", scrub: 0.4,
        onUpdate: (s) => {
          const { i, minute } = timeAt(s.progress);
          setActive(i);
          if (clock.current) clock.current.textContent = minuteText(minute);
        },
      },
    });
    line.fromTo("[data-dusk]", { opacity: 1 }, { opacity: 0, duration: 0.3 }, 0.05)
      .fromTo("[data-stars]", { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0.15)
      .fromTo("[data-moon]", { left: "8%" }, { left: "88%", duration: 0.75 }, 0.08)
      .fromTo("[data-moon]", { top: "68%" }, { top: "26%", duration: 0.375, ease: "sine.out" }, 0.08)
      .to("[data-moon]", { top: "72%", duration: 0.375, ease: "sine.in" }, 0.455)
      .to("[data-stars]", { opacity: 0, duration: 0.15 }, 0.72)
      .fromTo("[data-dawn]", { opacity: 0 }, { opacity: 1, duration: 0.24 }, 0.74);
    trigger.current = line.scrollTrigger ?? null;
  }, { scope: box, dependencies: [moves], revertOnUpdate: true });
  const go = (i: number) => {
    const t = trigger.current;
    if (t) window.scrollTo({ top: t.start + ((i + 0.3) / NIGHT.length) * (t.end - t.start), behavior: "smooth" });
  };
  return (
    <section ref={box} id="night" aria-label="One night at the shop" className={cn("relative", moves && "h-[420vh]")}>
      <div className={cn("grid gap-4 lg:grid-cols-2", moves && "sticky top-4 h-[calc(100dvh-2rem)]")}>
        <Sky clock={clock} moves={moves} />
        <div className="card flex flex-col gap-4 p-4">
        <ol className="grid flex-1 content-center">
          {NIGHT.map((e, i) => {
            const open = !moves || i === active;
            return (
              <li key={e.at} className="border-b last:border-0">
                <button type="button" disabled={!moves} aria-expanded={open} onClick={() => go(i)} className="ring-focus flex w-full items-center gap-2.5 rounded-lg py-3 text-left disabled:cursor-default">
                  {e.kind ? <KindMark kind={e.kind} /> : <LogoMark className="size-9" />}
                  <span className={cn("min-w-0 flex-1 text-[1.0625rem] font-semibold transition-colors", !open && "text-soft")}>{e.title}</span>
                  <span className="figure shrink-0 text-sm text-soft">{minuteText(e.at % 1440)}</span>
                </button>
                <div className={cn("grid transition-[grid-template-rows,opacity] duration-500", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                  <div className="overflow-hidden">
                    <div className="grid gap-2 pb-4 sm:pl-[2.875rem]">
                      {e.asks && i < NIGHT.length - 1 && <Says mine>{e.asks}</Says>}
                      {e.asks ? <Says>{e.says}</Says> : <p className="text-soft">{e.says}</p>}
                      {e.asks && i === NIGHT.length - 1 && <Says mine>{e.asks}</Says>}
                      <Tag tone={e.end[1]} className="justify-self-start">{e.end[0]}</Tag>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <Morning passed={moves ? active : NIGHT.length - 1} />
        </div>
      </div>
    </section>
  );
}
/** What the owner finds the next day. It grows while the night goes by. */
function Morning({ passed }: { passed: number }) {
  const n = (end: string) => NIGHT.slice(0, passed + 1).filter((e) => e.end[0] === end).length;
  return (
    <div className="rounded-xl bg-panel p-4">
      <h3 className="text-sm font-medium text-soft">What Nora finds in the morning</h3>
      <dl className="mt-2 grid grid-cols-3 gap-4">{([["Visits booked", n(OUTCOMES.BOOKED.name)], ["Questions answered", n(OUTCOMES.ANSWERED.name)], ["Calls to return", n("Handed to Nora")]] as const).map(([name, value]) => <div key={name} className="flex flex-col-reverse"><dt className="text-sm text-soft">{name}</dt><dd className="figure display text-[1.75rem]"><motion.span key={value} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="inline-block">{value}</motion.span></dd></div>)}</dl>
    </div>
  );
}
export const Says = ({ mine, children }: { mine?: boolean; children: React.ReactNode }) => <p className={cn("max-w-[88%] rounded-2xl px-3.5 py-2 text-[0.9375rem]", mine ? "justify-self-end rounded-br-md bg-pine text-white" : "justify-self-start rounded-bl-md bg-moss-soft")}>{children}</p>;

const STARS = Array.from({ length: 46 }, (_, i) => [(i * 61.8) % 100, (i * 37.7) % 62, i % 7 ? 1.5 : 2.5]);
function Sky({ clock, moves }: { clock: React.RefObject<HTMLParagraphElement | null>; moves: boolean }) {
  return (
    <div className="relative flex min-h-[24rem] flex-col overflow-hidden rounded-2xl bg-[linear-gradient(#0c1f2b,#16394a_70%,#28566a)] text-white">
      <span aria-hidden data-dusk className={cn("absolute inset-0 bg-[linear-gradient(#38406e,#7a5a86_45%,#e08d62_78%,#f3c07a)]", !moves && "opacity-0")} />
      <span aria-hidden data-stars className="absolute inset-0">{STARS.map(([x, y, s], i) => <span key={i} className="absolute rounded-full bg-white/80" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s }} />)}</span>
      <span aria-hidden data-moon className="absolute top-[26%] left-[72%] size-14 -translate-x-1/2 rounded-full bg-[#f3efe0] shadow-[0_0_60px_12px_rgb(243_239_224/0.28)]"><span className="absolute top-3 left-4 size-3 rounded-full bg-black/8" /><span className="absolute top-7 left-7 size-4 rounded-full bg-black/8" /></span>
      <span aria-hidden data-dawn className="absolute inset-0 bg-[linear-gradient(#2f6f8f,#6fa9b8_50%,#f6cf9a_85%)] opacity-0" />
      <div className="relative p-4 sm:p-8">
        <h2 className="display max-w-[14ch] text-[2rem] sm:text-[2.5rem]">One night at a garden shop</h2>
        <p ref={clock} className={cn("figure display mt-4 text-[1.75rem] text-white/85", !moves && "hidden")}>5 PM</p>
      </div>
      <Street />
    </div>
  );
}
/** The shop is closed, only its lantern is on. */
function Street() {
  return (
    <svg aria-hidden viewBox="0 0 640 230" className="relative mt-auto w-full">
      <defs><radialGradient id="glow"><stop stopColor="#f4c95d" stopOpacity="0.75" /><stop offset="1" stopColor="#f4c95d" stopOpacity="0" /></radialGradient></defs>
      <path d="M0 150Q120 96 250 140T520 120T640 138V230H0Z" fill="#0d2b28" opacity="0.55" />
      <g fill="#0b211d"><path d="M30 200V128l46-34 46 34v72zM470 200v-92h110v92z" /><path d="M462 110l63-38 63 38z" /><path d="M0 198h640v32H0z" /></g>
      <path d="M214 200V96l98-58 98 58v104z" fill="#17443a" /><path d="M200 100 312 32l112 68-7 11L312 48 207 111z" fill="#0b211d" />
      <circle cx="368" cy="128" r="92" fill="url(#glow)" />
      <rect x="292" y="126" width="46" height="74" rx="3" fill="#b9502a" /><circle cx="330" cy="164" r="2.6" fill="#f0d08a" />
      <rect x="236" y="126" width="38" height="34" rx="2" fill="#0d2b28" /><path d="M255 126v34M236 143h38" stroke="#efe9da" strokeWidth="2.4" /><rect x="236" y="126" width="38" height="34" rx="2" fill="none" stroke="#efe9da" strokeWidth="3" />
      <path d="M368 98v14" stroke="#efe9da" strokeWidth="2" /><path d="M356 120l12-9 12 9z" fill="#0b211d" /><path d="M359 121h18l-3 17h-12z" fill="#f4c95d" />
      <g fill="#1d5a45"><circle cx="150" cy="176" r="24" /><circle cx="176" cy="186" r="17" /><circle cx="438" cy="184" r="19" /><circle cx="458" cy="190" r="13" /></g>
    </svg>
  );
}
