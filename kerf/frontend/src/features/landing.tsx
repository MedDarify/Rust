"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Check, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { ShopFloor } from "@/components/three/shop-floor";
import { AgentMark, StateTag } from "@/components/shared/bits";
import { MachinePicture } from "@/components/shared/pieces";
import { Button } from "@/components/ui/button";
import { MACHINES } from "@/lib/names";
import type { WorkCenter } from "@/lib/types";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const STOPS = [
  { kind: "part", name: "Quote", text: "Write it from the price list. Won means one press: the order is there, with its promised day." },
  { kind: "mill", name: "Plan", text: "The order becomes work orders. Each step gets a machine and a time, and the material is kept for it." },
  { kind: "lathe", name: "Make", text: "People at the machine report good parts and scrap. The plan moves along by itself." },
  { kind: "inspect", name: "Check", text: "Type what you measured. Out of tolerance stops the order and opens a report." },
  { kind: "rack", name: "Ship", text: "Parts leave the shelf from the oldest lot, so you know which steel went to which customer." },
  { kind: "assembly", name: "Get paid", text: "Shipping writes the invoice. Next to it stands what the job cost, against what you thought it would." },
];

/** One order on its way through the shop. On a wide screen the page stands still while the belt runs. */
export function Journey() {
  const root = useRef<HTMLElement>(null);
  const belt = useRef<HTMLOListElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(min-width: 1024px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)", () => {
        const far = () => (belt.current?.scrollWidth ?? 0) - (belt.current?.clientWidth ?? 0);
        gsap
          .timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: root.current, start: "top top", end: () => `+=${far() * 1.1}`, pin: true, scrub: 0.6, invalidateOnRefresh: true } })
          .to(belt.current, { x: () => -far() }, 0)
          .fromTo(line.current, { scaleX: 1 / STOPS.length }, { scaleX: 1 }, 0);
      });
      return () => media.revert();
    },
    { scope: root },
  );
  return (
    <section ref={root} className="overflow-hidden lg:flex lg:min-h-dvh lg:flex-col lg:justify-center">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-10">
        <h2 className="wide max-w-[18ch] text-4xl leading-[1.05] font-semibold sm:text-6xl">One order, from the first price to the last payment.</h2>
        <div aria-hidden className="mt-10 h-1 rounded-full bg-well max-lg:hidden"><span ref={line} className="block h-full origin-left rounded-full bg-lime-deep" /></div>
        <ol ref={belt} className="mt-8 flex gap-4 max-lg:-mx-5 max-lg:snap-x max-lg:snap-mandatory max-lg:overflow-x-auto max-lg:px-5 max-lg:pb-4 max-lg:[scrollbar-width:none]">
          {STOPS.map((s) => (
            <li key={s.name} className="lift w-[17rem] shrink-0 snap-center rounded-2xl bg-sheet p-3 sm:w-[24rem]">
              <MachinePicture kind={s.kind} className="h-44 sm:h-60" sizes="400px" />
              <h3 className="mt-5 px-2 text-xl font-semibold">{s.name}</h3>
              <p className="mt-1.5 px-2 pb-3 text-soft">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const center = (code: string, name: string, kind: string, state: string, x: number, y: number, note?: string): WorkCenter => ({ id: code, code, name, kind, state, x, y, stateSince: "", stateNote: note, hourlyRate: 0, capacityMinutes: 0, oee: 0 });
/* An example, so this page needs no server. The app shows the real machines. */
const HALL = [
  center("MC-1", "5-axis mill", "MILL", "RUNNING", -9, -5),
  center("MC-2", "Vertical mill A", "MILL", "RUNNING", -4.5, -5),
  center("MC-3", "Vertical mill B", "MILL", "SETUP", 0, -5),
  center("LT-1", "Turning center", "LATHE", "RUNNING", 4.5, -5),
  center("LT-2", "Bar-feed lathe", "LATHE", "IDLE", 9, -5),
  center("LS-1", "Fiber laser", "LASER", "RUNNING", -9, 0.5),
  center("PB-1", "Press brake", "BRAKE", "DOWN", -4.5, 0.5, "Waiting for a spare part"),
  center("WC-1", "Robot weld cell", "WELD", "RUNNING", 0.5, 0.5),
  center("PT-1", "Powder coat line", "PAINT", "RUNNING", 6.5, 0.5),
  center("AS-1", "Assembly bench A", "ASSEMBLY", "RUNNING", -6.5, 6),
  center("AS-2", "Assembly bench B", "ASSEMBLY", "IDLE", -1, 6),
  center("QC-1", "Measuring machine", "INSPECT", "RUNNING", 5.5, 6),
];
const SAYS: Record<string, string> = { RUNNING: "It makes parts right now.", SETUP: "Somebody is setting it up for the next job.", IDLE: "It is free for the next job.", DOWN: "Waiting for a spare part. The agents already plan around it." };

/** The hall in 3D, to try. Press a machine to stop it or start it. */
export function HallDemo() {
  const [picked, setPicked] = useState("");
  const [stopped, setStopped] = useState<string[]>(["PB-1"]);
  const centers = useMemo(() => HALL.map((c) => ({ ...c, state: stopped.includes(c.id) ? "DOWN" : c.state === "DOWN" ? "RUNNING" : c.state })), [stopped]);
  const c = centers.find((x) => x.id === picked);
  return (
    <div className="lift relative overflow-hidden rounded-2xl bg-sheet sm:rounded-3xl">
      <ShopFloor centers={centers} picked={picked} onPick={setPicked} className="h-[24rem] sm:h-[36rem] lg:h-[42rem]" />
      <AnimatePresence>
        {c && (
          <motion.div key={c.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.2 }} className="z-4 bg-sheet p-5 sm:absolute sm:right-5 sm:bottom-5 sm:w-80 sm:rounded-2xl sm:shadow-xl sm:shadow-black/10">
            <p className="flex items-center justify-between gap-3 font-semibold">{c.name}<StateTag of={MACHINES} value={c.state} /></p>
            <p className="mt-2 text-sm text-soft">{SAYS[c.state]}</p>
            <Button variant={c.state === "DOWN" ? "default" : "outline"} size="lg" className="mt-4 w-full" onClick={() => setStopped((all) => (all.includes(c.id) ? all.filter((x) => x !== c.id) : [...all, c.id]))}>{c.state === "DOWN" ? "Start it again" : "Stop it"}</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const ENDS = { yes: "PO-1154 goes to Precision Bearing Co-op. Your name stands next to it in the log.", no: "Nothing is bought. The agent keeps your reason and does not ask again today." };
/** A suggestion to decide on, as it looks in the app. */
export function SuggestionDemo() {
  const [said, setSaid] = useState<keyof typeof ENDS | null>(null);
  return (
    <div className="rounded-2xl bg-sheet p-3 text-ink">
      <MachinePicture kind="rack" className="h-44" sizes="480px" />
      <div className="px-2 pt-4 pb-2">
        <p className="flex items-center gap-2 text-sm text-soft"><AgentMark kind="BUYER" className="size-6" />Buyer agent</p>
        <h3 className="mt-3 text-xl leading-snug font-semibold">Order linear bearings from Precision Bearing Co-op</h3>
        <p className="mt-1.5 text-soft">Linear bearing LM20 lasts 8 more days, and the supplier needs 7 days to deliver.</p>
        <p className={cn("mt-4 rounded-lg px-3 py-2.5 text-sm", said === "no" ? "bg-well" : "bg-brand-soft")} aria-live="polite">{said ? ENDS[said] : <><span className="font-medium">When you approve:</span> sends a purchase order for $18,630.</>}</p>
        <div className="mt-4 flex gap-2">
          {said ? <Button size="lg" variant="outline" onClick={() => setSaid(null)}>Decide again</Button> : <><Button size="lg" onClick={() => setSaid("yes")}><Check />Approve</Button><Button size="lg" variant="outline" onClick={() => setSaid("no")}><X />Reject</Button></>}
        </div>
      </div>
    </div>
  );
}
