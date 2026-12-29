"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { ProductArt } from "@/components/art/product-art";
import { Tag } from "@/components/shared/bits";
import type { Tone } from "@/lib/names";

const SLIPS: { id: number; from: string; title: string; text: string; amount: string; art: string; tint: string; sign: string; tag: string; tone: Tone }[] = [
  { id: 1, from: "Stock agent, 4 min ago", title: "Reorder 140 units of Camp lantern", text: "9 days left on the shelf, and the supplier takes 12. Signing today keeps the gap small.", amount: "$2,940, 92% sure", art: "lantern", tint: "#C08A2E", sign: "Sign order", tag: "Today", tone: "bad" },
  { id: 2, from: "Pricing agent, 12 min ago", title: "Drop Enamel mug to $16", text: "Another shop sells it for $16. You still keep a 63% margin.", amount: "$18 to $16", art: "mug", tint: "#2F6B9A", sign: "Sign price", tag: "Fits your limits", tone: "good" },
  { id: 3, from: "Care agent, 18 min ago", title: "Refund Ines for a rain jacket", text: "Too small, says the note. It is a fourth order and a first refund.", amount: "$64, over your $50 limit", art: "jacket", tint: "#4E7D6B", sign: "Sign refund", tag: "Over 1 limit", tone: "warn" },
];

/** Three slips to try. The name written on the first one is used for the rest. */
export function DemoSlips() {
  const [at, setAt] = useState(0);
  const [name, setName] = useState("");
  const [signed, setSigned] = useState(false);
  const still = useReducedMotion();
  const slip = SLIPS[at % SLIPS.length];
  const left = SLIPS.length - (at % SLIPS.length);
  const who = name.trim() || "You";
  const sign = () => {
    if (signed) return;
    setSigned(true);
    setTimeout(() => { setAt((n) => n + 1); setSigned(false); }, still ? 500 : 1250);
  };
  return (
    <div className="relative mx-auto w-full max-w-[28rem] pb-6">
      <div aria-hidden className="absolute inset-x-8 top-6 bottom-0 rounded-xl bg-white/15 transition-opacity" style={{ opacity: left > 2 ? 1 : 0 }} />
      <div aria-hidden className="absolute inset-x-4 top-3 bottom-3 rounded-xl bg-white/30 transition-opacity" style={{ opacity: left > 1 ? 1 : 0 }} />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.form
          key={at}
          aria-label="Try signing a slip"
          onSubmit={(e) => { e.preventDefault(); sign(); }}
          initial={still ? false : { y: 12, scale: 0.96, opacity: 0.6 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={still ? { opacity: 0 } : { x: 360, rotate: 8, opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.3, 0, 0.2, 1] }}
          className="relative rounded-xl bg-sheet p-5 text-ink shadow-2xl sm:p-6"
        >
          <div className="flex items-start gap-4">
            <ProductArt art={slip.art} tint={slip.tint} className="size-14" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-soft">{slip.from}</p><Tag tone={slip.tone}>{slip.tag}</Tag></div>
              <p className="mt-0.5 text-lg leading-snug font-semibold">{slip.title}</p>
            </div>
          </div>
          <p className="mt-4 min-h-12 text-soft">{slip.text}</p>
          <p className="figure mt-3 text-sm font-medium">{slip.amount}</p>
          <div className="mt-4 flex items-center gap-3">
            <div className="relative h-11 min-w-0 flex-1 rounded-full bg-secondary focus-within:ring-3 focus-within:ring-ring/50">
              {signed ? <span className="write absolute inset-x-4 bottom-1 truncate pr-4 font-pen text-[2.5rem] leading-9 text-pen">{who}</span> : (
                <input value={name} maxLength={22} onChange={(e) => setName(e.target.value)} aria-label="Your name" placeholder="Your name" autoComplete="off" className="absolute inset-0 w-full rounded-full bg-transparent px-4 text-base outline-none placeholder:text-soft" />
              )}
            </div>
            <button type="submit" disabled={signed} className="h-11 shrink-0 rounded-full bg-brand px-5 font-medium text-primary-foreground outline-none hover:bg-brand/88 focus-visible:ring-3 focus-visible:ring-ring/50">{signed ? "Signed" : slip.sign}</button>
          </div>
        </motion.form>
      </AnimatePresence>
      <p role="status" className="sr-only">{at > 0 && !signed ? `Signed. Next slip: ${slip.title}` : ""}</p>
    </div>
  );
}
