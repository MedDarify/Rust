import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ContainerScroll } from "@/components/aceternity/container-scroll";
import { Spotlight } from "@/components/aceternity/spotlight";
import { Logo, LogoMark } from "@/components/art/logo";
import { HeroCut } from "@/components/three/hero";
import { Button } from "@/components/ui/button";
import { HallDemo, Journey, SuggestionDemo } from "@/features/landing";
import analytics from "../../public/shots/analytics.png";
import home from "../../public/shots/home.png";
import phone from "../../public/shots/phone.png";
import schedule from "../../public/shots/schedule.png";

const LIME = "bg-lime text-[#1b1b17] hover:bg-[#d6f95a]";

export default function Page() {
  return (
    <div className="overflow-x-clip">
      <div className="p-2 sm:p-3">
        <div className="deep relative overflow-hidden rounded-3xl">
          <Spotlight className="-top-40 left-0 md:-top-24 md:left-40" fill="#eaffa0" />
          <header className="relative z-10 flex items-center justify-between p-5 sm:p-8">
            <Logo />
            <Button size="lg" nativeButton={false} className="bg-white text-[#1b1b17] hover:bg-white/90" render={<Link href="/login" />}>Sign in</Button>
          </header>
          <HeroCut className="relative h-[17rem] sm:h-[24rem] lg:-mt-16 lg:h-[clamp(20rem,54vh,34rem)]" />
          <div className="relative z-10 grid gap-x-12 gap-y-6 p-5 pb-10 sm:p-8 sm:pb-12 lg:grid-cols-[1.25fr_1fr] lg:items-end lg:p-12">
            <h1 className="text-[2.75rem] leading-[0.98] font-semibold tracking-[-0.045em] text-balance sm:text-7xl xl:text-[5.25rem]">Every cut costs something. Know what.</h1>
            <div>
              <p className="max-w-[46ch] text-lg leading-relaxed text-white/85">The kerf is the bit of steel a saw turns to dust. Kerf finds the rest of what your shop loses: machines that wait, parts made twice, prices that no longer pay.</p>
              <Button size="lg" nativeButton={false} className={`mt-6 h-12 px-6 text-base ${LIME}`} render={<Link href="/login" />}>Open the sample shop<ArrowRight /></Button>
            </div>
          </div>
        </div>
      </div>

      <main>
        <section className="mx-auto max-w-7xl px-3 pt-16 sm:px-8 sm:pt-24">
          <ContainerScroll><Image src={home} alt="The first screen of Kerf: how the day stands, three suggestions of the agents, the machines, shipped value and OEE" priority sizes="(min-width: 1152px) 1152px, 100vw" className="h-auto w-full" /></ContainerScroll>
        </section>

        <Journey />

        <section className="mx-auto max-w-7xl px-3 py-16 sm:px-8 sm:py-24">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-3 px-2 sm:mb-10">
            <h2 className="wide max-w-[16ch] text-4xl leading-[1.05] font-semibold sm:text-6xl">The whole floor, without the walk.</h2>
            <p className="max-w-[42ch] text-soft">This hall is live 3D. Press a machine and stop it: the lamp turns red, as it does for everybody who has the app open.</p>
          </div>
          <HallDemo />
        </section>

        <section className="p-2 sm:p-3">
          <div className="deep overflow-hidden rounded-3xl">
            <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-24 lg:grid-cols-[1fr_30rem] lg:gap-20">
              <div>
                <h2 className="wide max-w-[15ch] text-4xl leading-[1.05] font-semibold sm:text-6xl">Agents look. People decide.</h2>
                <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-white/85">Five agents read the numbers every few minutes: the plan, the stock, the scrap, the repairs and the prices. Each suggestion says why, and what exactly will happen when you agree.</p>
                <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-white/85">An admin can let an agent act alone, up to a limit in dollars. The log keeps every step either way.</p>
              </div>
              <SuggestionDemo />
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-x-6 gap-y-14 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-12">
          <figure className="lg:col-span-8">
            <Image src={schedule} alt="The plan of one week with a row for every machine" placeholder="blur" sizes="(min-width: 1024px) 800px, 100vw" className="lift h-auto w-full rounded-2xl" />
            <figcaption className="mt-5 max-w-[56ch]"><h2 className="text-2xl font-semibold">Drag a job, and see what it moves</h2><p className="mt-1.5 text-soft">Each machine has its row. Put a step somewhere else and the steps behind it follow. A red frame means it will be late.</p></figcaption>
          </figure>
          <figure className="lg:col-span-4 lg:row-span-2">
            <div className="flex justify-center overflow-hidden rounded-2xl bg-lime px-8 pt-10"><Image src={phone} alt="Kerf on a phone, with the running step of a work order" placeholder="blur" sizes="320px" className="h-auto w-full max-w-72 rounded-t-[1.75rem] border-x-6 border-t-6 border-[#1b1b17]" /></div>
            <figcaption className="mt-5"><h2 className="text-2xl font-semibold">At the machine, on a phone</h2><p className="mt-1.5 text-soft">An operator sees the next step and reports parts with big buttons. Sales, invoices and settings stay out of the way: every role gets its own menu.</p></figcaption>
          </figure>
          <figure className="lg:col-span-8">
            <Image src={analytics} alt="Analytics with OEE, shipped value, reasons for stops and parts made" placeholder="blur" sizes="(min-width: 1024px) 800px, 100vw" className="lift h-auto w-full rounded-2xl" />
            <figcaption className="mt-5 max-w-[56ch]"><h2 className="text-2xl font-semibold">Where the time and the money went</h2><p className="mt-1.5 text-soft">Compare a week, a month, a quarter or a year with the one before. Every chart can turn into a table.</p></figcaption>
          </figure>
        </section>
      </main>

      <footer className="p-2 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-8 rounded-3xl bg-lime p-8 text-[#1b1b17] sm:p-14">
          <h2 className="wide max-w-[16ch] text-4xl leading-[1.05] font-semibold sm:text-6xl">Walk through a shop that is already running.</h2>
          <div><Button size="lg" nativeButton={false} className="h-12 bg-[#1b1b17] px-6 text-base text-white hover:bg-[#1b1b17]/88" render={<Link href="/login" />}>Open the sample shop<ArrowRight /></Button><p className="mt-4 flex items-center gap-2 text-sm"><LogoMark className="size-5" />Tamarack Machine Works is made up.</p></div>
        </div>
      </footer>
    </div>
  );
}
