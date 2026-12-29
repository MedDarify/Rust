import { ArrowRight, Check, Eye, LockKeyhole, Minus } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { BentoCard, BentoGrid } from "@/components/aceternity/bento-grid";
import { ContainerScroll } from "@/components/aceternity/container-scroll";
import { Spotlight } from "@/components/aceternity/spotlight";
import { StickyScroll } from "@/components/aceternity/sticky-scroll";
import { LogoMark } from "@/components/art/logo";
import { BedGauge } from "@/components/charts/bed-gauge";
import { Button } from "@/components/ui/button";
import appeal from "../../public/shots/appeal.png";
import beds from "../../public/shots/beds.png";
import board from "../../public/shots/board.png";
import claims from "../../public/shots/claims.png";
import overview from "../../public/shots/overview.png";
import phone from "../../public/shots/phone.png";

const Shot = ({ src, alt }: { src: StaticImageData; alt: string }) => <Image src={src} alt={alt} placeholder="blur" sizes="(min-width: 1024px) 640px, 100vw" className="lift h-auto w-full rounded-2xl" />;

const DAY = [
  { title: "Move people through the building", text: "One board follows every visit from the waiting room to the way out. Drag a card or press its button, and the whole team sees it. Each step keeps its time, so the waiting numbers are measured, not guessed.", picture: <Shot src={board} alt="The patient flow board with columns for waiting, with the doctor, diagnostics, checkout and done" /> },
  { title: "Find a bed without a phone call", text: "Every ward shows its beds as they are: taken, reserved, being cleaned, in repair or free. A white dot means someone leaves within six hours.", picture: <Shot src={beds} alt="Bed maps of three wards" /> },
  { title: "Read a suggestion before it happens", text: "Six helpers look for open slots, short shifts, unsent bills and denied claims. Each suggestion shows its reasons and what will change. It waits until someone with the right role says yes or no.", picture: <Shot src={appeal} alt="A suggestion to appeal a denied claim, with reasons and the steps that follow" /> },
  { title: "See which money is running late", text: "Finished visits turn into draft claims. Denials show how many days are left to appeal, with the most urgent on top.", picture: <Shot src={claims} alt="The billing page with unpaid claims by age" /> },
];

const ROLES: [string, (typeof Check)[]][] = [
  ["Front desk", [Check, Minus, Minus]],
  ["Nurse", [Eye, Check, Minus]],
  ["Billing", [Eye, Minus, Check]],
];

export default function Page() {
  return (
    <div className="overflow-x-clip">
      <div className="deep relative overflow-hidden pb-24 sm:pb-32">
        <Spotlight className="-top-40 left-0 md:-top-20 md:left-40" fill="#d8ffe9" />
        <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between p-5 sm:p-8">
          <span className="inline-flex items-center gap-2.5"><LogoMark className="rounded-[10px] ring-1 ring-white/30" /><span className="wide text-lg font-semibold">Wardline</span></span>
          <Button size="lg" nativeButton={false} className="bg-white text-[#14171a] hover:bg-white/90" render={<Link href="/login" />}>Sign in</Button>
        </header>
        <div className="relative z-10 mx-auto max-w-6xl px-5 pt-12 pb-14 sm:px-8 sm:pt-20 sm:pb-20">
          <h1 className="max-w-[15ch] text-5xl leading-[1.02] font-semibold tracking-[-0.045em] sm:text-7xl">Know where every patient is.</h1>
          <p className="mt-6 max-w-[50ch] text-lg leading-relaxed text-white/90">Wardline puts the beds, visits, staff and claims of a hospital network on one screen. It suggests the next step, and a person decides.</p>
          <Button size="lg" nativeButton={false} className="mt-8 h-12 bg-white px-6 text-base text-[#14171a] hover:bg-white/90" render={<Link href="/login" />}>Open the sample hospital<ArrowRight /></Button>
        </div>
        <div className="relative z-10 px-3 sm:px-8"><ContainerScroll><Image src={overview} alt="The Wardline overview with bed occupancy, today’s visits, a suggestion, patient flow and waiting time" priority sizes="(min-width: 1152px) 1152px, 100vw" className="h-auto w-full" /></ContainerScroll></div>
      </div>

      <main>
        <section className="mx-auto max-w-6xl px-5 pt-20 sm:px-8 lg:pt-10">
          <StickyScroll content={DAY} />
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <h2 className="wide max-w-[20ch] text-3xl font-semibold sm:text-5xl">Careful with people, and with what it knows about them.</h2>
          <BentoGrid className="mt-10">
            <BentoCard className="md:col-span-4" title="Each role sees its own part" picture={
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-soft">{["", "Schedule", "Vitals and labs", "Claims"].map((h, i) => <th key={i} scope="col" className="pb-3 text-center font-medium first:text-left">{h || <span className="sr-only">Role</span>}</th>)}</tr></thead>
                <tbody>{ROLES.map(([name, marks]) => <tr key={name} className="border-t"><th scope="row" className="py-3 text-left font-medium">{name}</th>{marks.map((Icon, i) => <td key={i}><span className={`mx-auto grid size-8 place-items-center rounded-full ${Icon === Check ? "bg-brand text-white dark:text-[#06281a]" : Icon === Eye ? "bg-brand-soft text-good" : "text-quiet"}`}><Icon className="size-4" aria-hidden /><span className="sr-only">{Icon === Check ? "Can change" : Icon === Eye ? "Can read" : "No access"}</span></span></td>)}</tr>)}</tbody>
              </table>
            }>The server checks the role on every request, so a hidden button is never the only lock.</BentoCard>
            <BentoCard className="md:col-span-2" title="Private until you ask" picture={
              <dl className="text-sm">{[["Phone", "••• ••• 2908"], ["Email", "o•••@example.com"], ["Address", "••••••"]].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b py-3"><dt className="text-soft">{k}</dt><dd className="font-medium">{v}</dd></div>)}<div className="mt-4 flex items-center gap-2 text-soft"><LockKeyhole className="size-4" aria-hidden />Opened by June Park, 10:42 AM</div></dl>
            }>Contact details stay covered. Opening them is written down, with the name and the time.</BentoCard>
            <BentoCard className="md:col-span-2" title="Always the live number" picture={<BedGauge value={84} label="84% of beds are taken"><p className="text-xs text-soft">Taken now</p><p className="numeral text-3xl">84%</p></BedGauge>}>The overview refreshes on its own while it is open.</BentoCard>
            <BentoCard className="md:col-span-4" title="It works on a phone" picture={<div className="relative mx-auto h-64 max-w-sm overflow-hidden rounded-t-[2rem] border-x-[6px] border-t-[6px] border-[#14171a] dark:border-line"><Image src={phone} alt="Wardline on a phone" sizes="384px" className="h-auto w-full" /></div>}>Every screen fits a small display, in light and in dark. The bar moves to the thumb.</BentoCard>
          </BentoGrid>
        </section>

        <section className="px-3 pb-3 sm:px-8 sm:pb-8">
          <div className="deep mx-auto max-w-6xl rounded-2xl px-6 py-14 sm:px-12 sm:py-20">
            <h2 className="wide max-w-[18ch] text-3xl font-semibold sm:text-5xl">Walk through a busy day.</h2>
            <p className="mt-4 max-w-[52ch] leading-relaxed text-white/90">The sample hospital has 1,400 made-up patients and a clock that keeps moving. Sign in as a nurse, a doctor or the front desk and see how the same day looks from there.</p>
            <Button size="lg" nativeButton={false} className="mt-8 h-12 bg-white px-6 text-base text-[#14171a] hover:bg-white/90" render={<Link href="/login" />}>Open the sample hospital<ArrowRight /></Button>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 pt-4 pb-10 text-sm text-soft sm:px-8"><p>Wardline is a demo project. Do not put real patient data in it.</p><Link href="/login" className="ring-focus rounded-full font-medium text-ink">Sign in</Link></footer>
    </div>
  );
}
