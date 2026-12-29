"use client";

import { useId, useState } from "react";
import { cn } from "cn";
import { Tag } from "@/components/shared/bits";

const REFUNDS = [
  { who: "Theo", why: "Mug came broken", amount: 18 },
  { who: "Sanna", why: "Wrong color socks", amount: 44 },
  { who: "Ines", why: "Jacket is too small", amount: 64 },
  { who: "Marcus", why: "Changed their mind", amount: 96 },
  { who: "Yuki", why: "Kettle leaks", amount: 128 },
  { who: "Priya", why: "Tarp never arrived", amount: 185 },
];

/** Moves a refund limit and shows which requests the agent would settle alone. */
export function LimitDemo() {
  const id = useId();
  const [limit, setLimit] = useState(75);
  const alone = REFUNDS.filter((r) => r.amount <= limit).length;
  return (
    <div className="rounded-xl bg-sheet p-5 lift sm:p-7">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="font-medium">Care may refund up to</label>
        <output htmlFor={id} className="numeral text-4xl">${limit}</output>
      </div>
      <input id={id} type="range" min={0} max={200} step={5} value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="mt-3 h-6 w-full accent-[var(--brand)]" />
      <ul className="mt-5 grid gap-2">
        {REFUNDS.map((r) => {
          const ok = r.amount <= limit;
          return (
            <li key={r.who} className={cn("flex items-center gap-4 rounded-lg px-4 py-3 transition-colors duration-200", ok ? "bg-brand-soft" : "bg-muted")}>
              <span className="min-w-0 flex-1"><span className="font-medium">{r.who}</span> <span className="text-soft">{r.why}</span></span>
              <span className="figure font-medium">${r.amount}</span>
              <span className="flex w-28 justify-end"><Tag tone={ok ? "good" : "warn"} className={cn(ok && "bg-transparent px-0")}>{ok ? "Refunded" : "Waits for you"}</Tag></span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-soft" role="status">{alone === REFUNDS.length ? "The agent settles all six." : alone === 0 ? "All six come to you." : `The agent settles ${alone} alone, ${REFUNDS.length - alone} come to you.`}</p>
    </div>
  );
}
