"use client";

import { Check as CheckIcon, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { ProductArt } from "@/components/art/product-art";
import { AgentMark, Tag } from "@/components/shared/bits";
import { usd, usdRound } from "@/lib/format";
import type { Check, Slip } from "@/lib/types";

export const SIGN: Record<Slip["kind"], string> = { reorder: "Sign order", price: "Sign price", refund: "Sign refund", hold: "Sign hold", size_guide: "Sign fix", describe: "Sign text" };

export function SlipMark({ slip, className }: { slip: Slip; className?: string }) {
  return slip.art ? <ProductArt {...slip.art} className={className} /> : <AgentMark kind={slip.agent} className={cn("size-10 [&_svg]:size-5", className)} />;
}

/** The one number that matters most on this slip. */
export function amountOf(slip: Slip) {
  const p = slip.payload;
  switch (slip.kind) {
    case "reorder": return usd(slip.amount_cents);
    case "refund": return usd(p.amount_cents ?? slip.amount_cents);
    case "hold": return usd(slip.amount_cents);
    case "price": return `${usd(p.from_cents ?? 0)} to ${usd(p.to_cents ?? 0)}`;
    default: return "No cost";
  }
}

export function SlipState({ slip }: { slip: Slip }) {
  if (slip.status === "rejected") return <Tag tone="bad">Sent back</Tag>;
  if (slip.status === "undone") return <Tag>Undone</Tag>;
  if (slip.status !== "waiting") return <Tag tone="good">{slip.status === "auto_approved" ? "Signed by guardrails" : "Signed"}</Tag>;
  const misses = slip.checks.filter((c) => !c.pass).length;
  if (slip.urgent) return <Tag tone="bad">Today</Tag>;
  return misses ? <Tag tone="warn">{misses === 1 ? "Over 1 limit" : `Over ${misses} limits`}</Tag> : <Tag tone="good">Fits your limits</Tag>;
}

export function Checks({ checks }: { checks: Check[] }) {
  return (
    <ul className="grid text-sm">
      {checks.map((c) => (
        <li key={c.label} className="flex items-baseline gap-2.5 border-b py-2 last:border-0">
          {c.pass ? <CheckIcon className="size-4 shrink-0 translate-y-0.5 text-good" aria-label="Passes" /> : <TriangleAlert className="size-4 shrink-0 translate-y-0.5 text-bad-ink" aria-label="Does not pass" />}
          <span className="min-w-0 flex-1">{c.label}</span>
          <span className={cn("figure shrink-0 font-medium", !c.pass && "text-bad-ink")}>{c.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** The dotted line a signature goes on. Writes the name when `signed` turns true. */
export function SignatureLine({ name, signed, className }: { name: string; signed: boolean; className?: string }) {
  return (
    <div className={cn("relative h-10 min-w-0 border-b border-dotted border-current/50", className)}>
      <span aria-hidden className="absolute bottom-0.5 left-0 text-xs opacity-60">x</span>
      {signed && <span className="write absolute bottom-0 left-4 max-w-full truncate pr-4 font-pen text-[2.5rem] leading-none whitespace-nowrap text-pen">{name}</span>}
    </div>
  );
}

export function impactOf(slip: Slip): { label: string; value: string } | null {
  if (!slip.impact_cents) return null;
  const value = usdRound(slip.impact_cents);
  switch (slip.kind) {
    case "reorder": return { label: "Sales it protects", value };
    case "price": return { label: slip.title.startsWith("Match") ? "At risk each week" : "Expected in 30 days", value };
    case "refund": return { label: "Spent here so far", value };
    default: return null;
  }
}
