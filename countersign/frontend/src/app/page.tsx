import Link from "next/link";
import { Logo } from "@/components/art/logo";
import { DemoSlips } from "@/components/landing/demo-slips";
import { LimitDemo } from "@/components/landing/limit-demo";
import { Desk, Phone } from "@/components/landing/shots";
import { AgentMark } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { AGENT_KINDS, AGENTS } from "@/lib/names";
import type { AgentKind } from "@/lib/types";

const EXAMPLES: Record<AgentKind, string> = {
  stock: "Camp lantern runs out in 9 days and the supplier takes 12. Order 140.",
  pricing: "Harbor & Pine sells the same mug for $2 less. Match them, you keep a 63% margin.",
  care: "Ines wants $64 back for a jacket that is too small. It arrived 6 days ago.",
  risk: "A first order for 11 kettles, sent express to a new address. Hold it.",
  catalog: "Rib beanie has no size guide, and people send it back for its size. Add one.",
};
const TITLE = "wide text-4xl leading-[1.05] font-semibold sm:text-5xl";

export default function Landing() {
  return (
    <>
      <div className="overflow-hidden bg-[radial-gradient(60rem_30rem_at_50%_-8rem,var(--brand-soft),transparent)]">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Logo />
          <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
            <Button size="lg" variant="ghost" nativeButton={false} render={<Link href="/login" />}>Sign in</Button>
            <Button size="lg" className="max-sm:hidden" nativeButton={false} render={<Link href="/signup" />}>Open a store</Button>
          </nav>
        </header>
        <section className="mx-auto max-w-6xl px-5 pt-12 sm:px-8 sm:pt-16">
          <h1 className="wide text-center text-[2.7rem] leading-none font-semibold sm:text-6xl lg:text-7xl"><span className="block">Agents write the slips.</span> <span className="block">You sign them.</span></h1>
          <p className="mx-auto mt-6 max-w-[56ch] text-center text-lg text-soft">Countersign watches the stock, prices, refunds and orders of your online store. Small things it does alone, inside limits you set. Everything else waits for your signature.</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<Link href="/signup" />}>Open a store</Button>
            <Button size="lg" variant="outline" className="h-12 px-6 text-base" nativeButton={false} render={<a href="#try" />}>Try signing one</Button>
          </div>
          <div className="relative mt-14 pb-16 sm:mt-16 lg:pb-24">
            <Desk name="home" alt="The home page: this week's sales, slips to sign, a clock with the work of every agent, orders and where shoppers stop" className="max-sm:hidden" />
            <Phone name="approvals-phone" alt="The approvals list on a phone" className="mx-auto w-60 sm:absolute sm:right-4 sm:bottom-6 sm:w-44 lg:-right-4 lg:bottom-10 lg:w-60" />
          </div>
        </section>
      </div>

      <main>
        <section id="try" className="scroll-mt-4 px-3 sm:px-5">
          <div className="mx-auto max-w-[80rem] overflow-hidden rounded-[1.75rem] night">
            <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-12 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:py-24">
              <div>
                <h2 className={TITLE}>Nothing risky happens without you</h2>
                <p className="mt-5 max-w-[46ch] text-lg text-white/80">A slip says what the agent wants to do, why, and what it costs. Write your name and sign one.</p>
              </div>
              <DemoSlips />
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-10 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:py-28">
          <div>
            <h2 className={TITLE}>You draw the line once</h2>
            <p className="mt-5 text-lg text-soft">Move the limit and see which refunds would still come to you. Every agent has limits like this, and anything it did alone can be undone for 24 hours.</p>
          </div>
          <LimitDemo />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8 lg:pb-28">
          <h2 className={`${TITLE} max-w-[16ch]`}>Five agents, each with one job</h2>
          <ul className="mt-10 grid gap-3 md:grid-cols-6">
            {AGENT_KINDS.map((k, i) => (
              <li key={k} className={`flex flex-col rounded-xl bg-sheet p-5 lift sm:p-6 ${i < 2 ? "md:col-span-3" : "md:col-span-2"}`}>
                <div className="flex items-center gap-3"><AgentMark kind={k} className="size-11 [&_svg]:size-5.5" /><div><h3 className="text-lg leading-6 font-semibold">{AGENTS[k].name}</h3><p className="text-sm text-soft">{AGENTS[k].job}</p></div></div>
                <p className="mt-6 rounded-lg bg-muted p-4">{EXAMPLES[k]}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="px-3 pb-3 sm:px-5 sm:pb-5">
          <div className="mx-auto max-w-[80rem] overflow-hidden rounded-[1.75rem] night">
            <div className="mx-auto max-w-6xl px-5 pt-16 sm:px-8 lg:pt-24">
              <div className="flex flex-col items-center text-center">
                <h2 className={TITLE}>Sign from anywhere</h2>
                <p className="mt-5 max-w-[46ch] text-lg text-white/80">The whole store fits on a phone: the morning numbers, the slips, and answers to your questions.</p>
                <Button size="lg" className="mt-8 h-12 bg-[#3fdc87] px-6 text-base text-[#04200f] hover:bg-[#3fdc87]/88" nativeButton={false} render={<Link href="/signup" />}>Open a store</Button>
              </div>
              <div className="mx-auto mt-14 -mb-24 grid max-w-3xl grid-cols-2 justify-center gap-4 sm:grid-cols-3 sm:gap-8">
                <Phone name="home-phone" alt="The home page on a phone" className="sm:translate-y-10" />
                <Phone name="slip-phone" alt="One slip on a phone, ready to sign" />
                <Phone name="ask-phone" alt="A question about the store and its answer, on a phone" className="max-sm:hidden sm:translate-y-10" />
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-soft sm:px-8">
        <Logo className="text-base text-ink" />
        <p>A demo project. It is not linked to real marketplaces, email or payments.</p>
      </footer>
    </>
  );
}
