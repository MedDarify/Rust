"use client";

import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { ContainerScroll } from "@/components/aceternity/container-scroll";
import { Spotlight } from "@/components/aceternity/spotlight";
import { Logo } from "@/components/art/logo";
import { Tag } from "@/components/shared/bits";
import { ThreadView } from "@/components/three/thread-view";
import { Button } from "@/components/ui/button";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const WAY = [
  { name: "The booking", title: "A free time, not a phone queue", text: "The calendar knows shifts, rooms and closed days, so it only offers times that work. When a day stays thin, the waitlist fills it, after you have seen the plan.", tag: ["Room on Thursday", "warn"], line: "15 patients on the waitlist fit" },
  { name: "The visit", title: "Every room at a glance", text: "Check a patient in, take them to a room, finish the visit. Everyone sees the same floor, live, from the front desk to the lab.", tag: ["In a room", "info"], line: "Room 2, for 12 minutes" },
  { name: "The note", title: "A note that checks itself", text: "The draft saves itself. If the note and the medicine list name two doses, Suture asks which one is right before anybody can sign.", tag: ["Two doses", "warn"], line: "20 mg in the note, 10 mg on the list" },
  { name: "The claim", title: "Nothing leaves by accident", text: "A claim goes out when its note is signed. If a payer refuses it, the appeal is written, waits for your yes, and can be taken back for ten minutes.", tag: ["Leaves in 9:41", "warn"], line: "Take it back until then" },
  { name: "The money", title: "Down to the last deposit", text: "What the bank got stands next to what the claims add up to. When they differ, you know by how much and where to look first.", tag: ["Matches", "good"], line: "126 claims, one deposit" },
] as const;

const SURE = [
  { say: "$27,454 is unpaid because of these refusals", tag: "Measured", tone: "good", part: 1, note: "Counted from your own claims" },
  { say: "The payer began to ask for an approval number", tag: "Likely", tone: "warn", part: 0.65, note: "Fits the numbers, but nobody wrote it down" },
  { say: "The other clinics will see the same next month", tag: "Not proven", tone: "plain", part: 0.25, note: "A guess to test, not a fact" },
] as const;

export function Landing() {
  const page = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      // The thread grows while you read down the way of a visit.
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo("[data-thread]", { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", ease: "none", scrollTrigger: { trigger: "[data-way]", start: "top 60%", end: "bottom 60%", scrub: 0.4 } });
        for (const el of gsap.utils.toArray<HTMLElement>("[data-knot]")) gsap.fromTo(el, { scale: 0 }, { scale: 1, duration: 0.35, ease: "back.out(2.5)", scrollTrigger: { trigger: el, start: "top 61%", toggleActions: "play none none reverse" } });
        gsap.fromTo("[data-bar]", { scaleX: 0 }, { scaleX: 1, duration: 0.9, stagger: 0.18, ease: "power3.out", scrollTrigger: { trigger: "[data-sure]", start: "top 70%" } });
      });
    },
    { scope: page },
  );
  return (
    <div ref={page} className="overflow-x-clip bg-sheet">
      <div className="bg-mint"><header className="mx-auto flex h-18 max-w-[84rem] items-center justify-between px-5 sm:px-8">
        <Link href="/" className="ring-focus rounded-lg"><Logo /></Link>
        <nav aria-label="Page" className="flex items-center gap-1 sm:gap-2">
          <Button variant="ghost" size="lg" className="max-sm:hidden" nativeButton={false} render={<a href="#way" />}>How it works</Button>
          <Button variant="ghost" size="lg" className="max-sm:hidden" nativeButton={false} render={<a href="#sure" />}>What it finds</Button>
          <Button size="lg" nativeButton={false} render={<Link href="/login" />}>Sign in</Button>
        </nav>
      </header></div>
      <main>
        <section className="relative bg-mint">
          <div className="mx-auto max-w-[84rem] px-5 pt-10 sm:px-8 sm:pt-16">
            <h1 className="say max-w-[15ch] text-[2.75rem] leading-[1.02] sm:text-7xl lg:text-[5.5rem]">One thread from the booking to the paid claim</h1>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
              <p className="max-w-[46ch] text-lg text-ink/75">Suture runs a group of clinics: calendar, notes, billing and staff. It reads all of them together and tells you, in one sentence, what needs you today.</p>
              <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<Link href="/login" />}>Open the sample practice</Button>
            </div>
          </div>
          <ThreadView className="mt-4 h-[44vh] min-h-80 w-full sm:h-[52vh]" />
        </section>

        <section id="way" className="bg-page py-24 sm:py-32">
          <div data-way className="relative mx-auto max-w-5xl px-5 sm:px-8">
            <span aria-hidden data-thread className="stitch-down absolute top-0 bottom-0 left-[1.85rem] w-[3px] text-green sm:left-[2.6rem] md:left-1/2 md:-ml-[1.5px]" />
            <ol className="grid gap-20 md:gap-28">
              {WAY.map((w, i) => (
                <li key={w.name} className="relative grid items-center gap-x-24 gap-y-5 pl-14 md:grid-cols-2 md:pl-0">
                  <span aria-hidden data-knot className="absolute top-2 left-0.5 z-1 size-5 rounded-full border-4 border-green bg-page md:top-1/2 md:left-1/2 md:-mt-2.5 md:-ml-2.5" />
                  <div className={i % 2 ? "md:order-2" : "md:text-right"}>
                    <p className="text-sm font-medium text-green">{w.name}</p>
                    <h2 className="say mt-1 text-3xl sm:text-4xl">{w.title}</h2>
                    <p className={`mt-3 max-w-[48ch] text-soft ${i % 2 ? "" : "md:ml-auto"}`}>{w.text}</p>
                  </div>
                  <div className={`w-fit rounded-xl border bg-sheet p-4 ${i % 2 ? "md:order-1 md:justify-self-end" : ""}`}><Tag tone={w.tag[1]}>{w.tag[0]}</Tag><p className="mt-2.5 text-sm">{w.line}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="relative overflow-hidden bg-green-deep px-4 py-24 text-white sm:px-8 sm:py-32">
          <Spotlight className="-top-40 left-0 md:-top-20 md:left-60" fill="#9fe0c0" />
          <div className="relative z-2">
            <h2 className="say mx-auto max-w-[20ch] text-center text-4xl leading-[1.08] sm:text-6xl">The page starts with the sentence that matters</h2>
            <p className="mx-auto mt-5 mb-14 max-w-[54ch] text-center text-white/75">Not twelve charts to compare before the first coffee. The money tree below it shows where the rest waits, claim by claim.</p>
            <ContainerScroll><Image src="/pictures/home.webp" alt="The overview of Suture: a headline about unbilled visits, and the money of the month as a tree" width={2400} height={1500} sizes="(min-width: 72rem) 72rem, 100vw" className="w-full" /></ContainerScroll>
          </div>
        </section>

        <section id="sure" data-sure className="mx-auto grid max-w-[84rem] items-center gap-x-20 gap-y-12 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-2">
          <div>
            <h2 className="say text-4xl leading-[1.08] sm:text-5xl">It tells you how sure it is</h2>
            <p className="mt-4 max-w-[50ch] text-lg text-soft">Suture keeps apart what it counted, what is likely, and what is only a guess. You see the claims behind every number, and nothing happens before a person says yes.</p>
          </div>
          <ul className="grid gap-7">
            {SURE.map((s) => (
              <li key={s.say}>
                <div className="flex items-start justify-between gap-4"><span className="say text-xl sm:text-2xl">{s.say}</span><Tag tone={s.tone} className="mt-1">{s.tag}</Tag></div>
                <span aria-hidden className="mt-3 block h-1.5 rounded-sm bg-well"><span data-bar className={`block h-full origin-left ${s.part === 1 ? "rounded-sm bg-[var(--c1)]" : s.tone === "warn" ? "stitch text-warn" : "stitch text-quiet"}`} style={{ width: `${s.part * 100}%` }} /></span>
                <p className="mt-2 text-sm text-soft">{s.note}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="border-t bg-page">
          <div className="mx-auto flex max-w-[84rem] flex-wrap items-end justify-between gap-8 px-5 py-20 sm:px-8 sm:py-28">
            <h2 className="say max-w-[18ch] text-4xl leading-[1.08] sm:text-6xl">Pull the thread and see where it goes</h2>
            <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<Link href="/login" />}>Open the sample practice</Button>
          </div>
        </section>
      </main>
      <footer className="border-t bg-page"><div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-soft sm:px-8"><Logo /><p>All clinics, people and numbers here are made up.</p></div></footer>
    </div>
  );
}
