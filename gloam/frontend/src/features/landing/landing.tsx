"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Moon, Sun } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Spotlight } from "@/components/aceternity/spotlight";
import { GlassFilter, LiquidGlass } from "@/components/glass/liquid";
import { Logo, LogoMark } from "@/components/shell/logo";
import { Sky } from "@/components/three/sky";
import { Button } from "@/components/ui/button";
import { dayAt, sunAt } from "@/lib/day";
import { SCENES } from "./scenes";

const FIRST = 6.5;
const DARK = 19.75;
const clock = (h: number) => `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.floor(((h % 1) * 60) / 5) * 5).padStart(2, "0")}`;
const RULES = [
  ["It asks before anything leaves", "Letters wait for a yes. You can change the text first."],
  ["It opens only what you gave it", "An agent has a list of files. Other files do not exist for it."],
  ["It writes down each step", "You see what was read, what was counted, and how long it took."],
  ["It stops when you say so", "One button ends a run. What it had written stays as a draft."],
];

/** One day with Gloam. Scrolling moves the clock, and the sky follows the clock. */
export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const sun = useRef<HTMLDivElement>(null);
  const day = useRef<HTMLElement>(null);
  const [hour, setHour] = useState(FIRST);
  const [scene, setScene] = useState(0);
  const night = hour >= DARK;

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rise = { y: still ? 0 : 1 };
    let stops: [at: number, hour: number][] = [];
    const place = (h: number) => {
      const { x, y } = sunAt(h);
      gsap.set(sun.current, { x: x * innerWidth, y: (1 - y + rise.y * 0.5) * innerHeight });
    };
    const update = () => {
      const h = dayAt(stops, scrollY);
      place(h);
      setHour(Math.round(h * 12) / 12);
      if (day.current) setScene(Math.min(SCENES.length - 1, Math.max(0, Math.floor((scrollY - day.current.offsetTop) / (innerHeight * 0.9) + 0.4))));
    };
    const measure = () => {
      stops = [...root.current!.querySelectorAll<HTMLElement>("[data-hour]")].map((el) => [el.getBoundingClientRect().top + scrollY, Number(el.dataset.hour)]);
      // The last stop counts at the end of the page, which can be before its own top.
      const end = document.documentElement.scrollHeight - innerHeight;
      stops = stops.map(([at, h]) => [Math.min(at, end), h]);
      update();
    };
    const ctx = gsap.context(() => {
      ScrollTrigger.create({ start: 0, end: "max", onUpdate: update, onRefresh: measure });
      if (still) return;
      gsap.to(rise, { y: 0, duration: 2.2, ease: "power3.out", onUpdate: () => place(dayAt(stops, scrollY)) });
      gsap.from("[data-rule]", { y: 60, autoAlpha: 0, stagger: 0.12, ease: "none", scrollTrigger: { trigger: "[data-rules]", start: "top 78%", end: "top 30%", scrub: 0.4 } });
      gsap.fromTo("[data-setting]", { yPercent: -35 }, { yPercent: 0, ease: "none", scrollTrigger: { trigger: "[data-end]", start: "top bottom", end: "bottom bottom", scrub: true } });
    }, root);
    measure();
    return () => ctx.revert();
  }, []);

  const go = (i: number) => scrollTo({ top: day.current!.offsetTop + i * innerHeight * 0.9 + 4, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const { View, bar } = SCENES[scene];

  return (
    <div ref={root} className={cn("relative text-ink transition-colors duration-700", night ? "dark" : "day [--soft:#434654]")}>
      <Sky hour={hour} dark={night} />
      <GlassFilter />
      <div className="pointer-events-none fixed inset-0 -z-[9] overflow-hidden" aria-hidden>
        <div ref={sun} className="absolute top-0 left-0 size-0">
          <div className={cn("absolute size-[min(46vw,26rem)] -translate-1/2 rounded-full transition-[scale,opacity,background] duration-1000", night ? "scale-[0.28] opacity-90" : "opacity-80")} style={{ background: night ? "radial-gradient(circle at 40% 35%, #fffaf0, #d9d6ee 70%)" : "radial-gradient(circle at 50% 30%, #fff6e0, #ffd096 45%, #ffa679)", boxShadow: night ? "0 0 160px 30px rgb(200 200 255 / 0.35)" : "0 0 120px 30px rgb(255 190 130 / 0.5)" }} />
        </div>
      </div>

      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-8"><Logo /><Button variant="ghost" size="lg" nativeButton={false} render={<Link href="/login" />}>Sign in</Button></header>

      <main>
        <section data-hour={FIRST} className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-7xl flex-col justify-end px-4 pb-32 sm:px-8">
          <div>
            <h1 className="display animate-rise max-w-[13ch] text-[clamp(2.9rem,8.2vw,7rem)] leading-[0.96]">Works from dawn to dusk. Asks before it sends.</h1>
            <p className="animate-rise mt-7 max-w-[46ch] [animation-delay:0.1s] text-lg leading-relaxed text-soft sm:text-xl">Gloam is one place for your chats, files, mail and pictures, with agents that do the regular work while you do yours.</p>
            <div className="animate-rise mt-8 flex flex-wrap [animation-delay:0.2s] gap-3"><Button size="lg" className="h-12 rounded-full px-6 text-base" nativeButton={false} render={<Link href="/login" />}>Open the workspace</Button><Button size="lg" variant="outline" className="h-12 rounded-full bg-sheet/50 px-6 text-base" onClick={() => go(0)}>Spend a day with it</Button></div>
          </div>
        </section>

        <section ref={day} className="relative" style={{ height: `${SCENES.length * 90 + 10}vh` }} aria-label="A day with Gloam">
          {SCENES.map((s, i) => <span key={s.hour} data-hour={s.hour} aria-hidden className="absolute" style={{ top: `${i * 90}vh` }} />)}
          <div className="sticky top-0 mx-auto grid min-h-dvh max-w-7xl content-center gap-6 px-4 pt-4 pb-24 sm:px-8 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-16">
            <ol className="order-2 lg:order-1">
              {SCENES.map((s, i) => {
                const on = i === scene;
                return (
                  <li key={s.title} className={cn("lg:block", !on && "hidden")}>
                    <button type="button" onClick={() => go(i)} aria-current={on ? "step" : undefined} className={cn("ring-focus flex w-full items-baseline gap-5 rounded-xl py-2 text-left transition-opacity duration-300", !on && "opacity-55 hover:opacity-100")}>
                      <span className="figure w-12 shrink-0 text-sm">{clock(s.hour)}</span>
                      <span className={cn("display leading-tight transition-[font-size] duration-300", on ? "text-[1.7rem] sm:text-[2.1rem]" : "text-xl")}>{s.title}</span>
                    </button>
                    <div className={cn("grid transition-[grid-template-rows,opacity] duration-400", on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}><p className="overflow-hidden pl-[4.25rem] text-[1.0625rem] leading-relaxed text-soft"><span className="block max-w-[44ch] pt-1 pb-4">{s.text}</span></p></div>
                  </li>
                );
              })}
            </ol>
            <div className="glass-strong order-1 flex h-[27rem] flex-col overflow-hidden rounded-[1.75rem] sm:h-[31rem] lg:order-2">
              <div className="flex items-center gap-2.5 border-b px-5 py-3 text-sm"><LogoMark className="size-5" /><span className="font-medium">{bar}</span></div>
              <div className="relative flex-1 overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div key={scene} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -40 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }} className="flex h-full flex-col justify-center p-5 sm:p-8"><View /></motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>

        <section data-hour={20.5} data-rules className="mx-auto grid min-h-dvh max-w-7xl content-center gap-12 px-4 py-28 sm:px-8 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
          <div><h2 className="display text-[2.4rem] leading-[1.05] sm:text-[3.4rem]">You go home. The agents keep to your rules.</h2><p className="mt-5 max-w-[44ch] text-lg leading-relaxed text-soft">Night runs do the slow work: they sort the inbox, check stock and get the morning report ready.</p></div>
          <dl className="grid content-start">{RULES.map(([name, text]) => <div key={name} data-rule className="border-t py-5 first:border-t-0 first:pt-0"><dt className="text-xl font-medium tracking-[-0.02em]">{name}</dt><dd className="mt-1.5 max-w-[52ch] text-soft">{text}</dd></div>)}</dl>
        </section>

        <section data-hour={23.5} data-end className="relative grid min-h-[92dvh] place-items-center overflow-hidden px-4 pb-24 text-center">
          <Spotlight className="-top-40 left-0 md:-top-20 md:left-40" />
          <div data-setting className="relative z-10 grid justify-items-center">
            <LogoMark className="mb-8 size-24" />
            <h2 className="display max-w-[14ch] text-[clamp(2.4rem,6.5vw,5rem)] leading-none">Tomorrow the report is there at eight.</h2>
            <Button size="lg" className="mt-9 h-12 rounded-full px-6 text-base" nativeButton={false} render={<Link href="/login" />}>Open the workspace</Button>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-7xl flex-wrap justify-between gap-x-8 gap-y-2 px-4 pb-28 text-sm text-soft sm:px-8"><p>The people and numbers on this page are made up.</p><a href="/api/docs" className="ring-focus rounded underline-offset-4 hover:underline">REST API</a></footer>

      <LiquidGlass className="fixed bottom-5 left-1/2 z-40 flex h-13 -translate-x-1/2 items-center gap-3 px-5" role="img" aria-label={`The clock on this page shows ${clock(hour)}`}>
        {night ? <Moon className="size-4.5" /> : <Sun className="size-4.5" />}
        <span className="figure w-[3.1rem] text-lg font-medium">{clock(hour)}</span>
        <span className="relative h-1.5 w-28 overflow-hidden rounded-full bg-well sm:w-44"><span className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${((hour - FIRST) / (23.5 - FIRST)) * 100}%` }} /></span>
      </LiquidGlass>
    </div>
  );
}
