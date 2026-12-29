"use client";

import { Check } from "lucide-react";
import type { Branch } from "@/components/charts/tree";
import { Panel } from "@/components/shared/bits";
import { plural, share, usdShort } from "@/lib/format";
import { DENIALS, payerName } from "@/lib/names";
import { monthName } from "@/lib/time";
import type { DenialFlow, MoneyMonth } from "@/lib/types";

/** The money of a month as a tree: what came in, and what the rest waits for. */
export function treeOf(m: MoneyMonth, clinic: string): Branch {
  const sum = (key: "allowed" | "paid" | "denied" | "waiting" | "draft", payer?: string) => m.cells.filter((c) => !payer || c.payer === payer).reduce((n, c) => n + c[key], 0);
  const at = clinic ? `&clinic=${clinic}` : "";
  const byPayer = (key: "paid" | "waiting" | "draft", tone: Branch["tone"], status: string) => m.payers.map((p) => ({ id: `${key}-${p.code}`, name: p.name, cents: sum(key, p.code), tone, href: `/app/billing/claims?status=${status}&payer=${p.code}${at}` })).filter((b) => b.cents > 0).sort((a, b) => b.cents - a.cents);
  const reasons = [...new Set(m.why.map((w) => w.denial))].map((d) => {
    const rows = m.why.filter((w) => w.denial === d);
    const payers = [...new Set(rows.map((w) => w.payer))].map((p) => {
      const own = rows.filter((w) => w.payer === p);
      return { id: `${d}-${p}`, name: payerName(p), cents: own.reduce((n, w) => n + w.cents, 0), note: plural(own.reduce((n, w) => n + w.claims, 0), "claim"), tone: "bad" as const, href: `/app/billing/claims?status=DENIED&denial=${d}&payer=${p}${at}` };
    });
    return { id: d, name: DENIALS[d] ?? d, cents: rows.reduce((n, w) => n + w.cents, 0), tone: "bad" as const, children: payers.sort((a, b) => b.cents - a.cents).slice(0, 4) };
  }).sort((a, b) => b.cents - a.cents).slice(0, 4);
  const open: Branch[] = [
    { id: "denied", name: "Refused", cents: sum("denied"), tone: "bad" as const, children: reasons },
    { id: "draft", name: "Never sent", cents: sum("draft"), tone: "warn" as const, children: byPayer("draft", "warn", "DRAFT") },
    { id: "waiting", name: "With the payer", cents: sum("waiting"), tone: "info" as const, children: byPayer("waiting", "info", "SENT") },
  ].filter((b) => b.cents > 0);
  const rest = open.reduce((n, b) => n + b.cents, 0);
  return { id: "all", name: "Earned", cents: sum("allowed"), note: plural(m.flow.claims, "claim"), children: [
    { id: "paid", name: "Collected", cents: sum("paid"), tone: "good" as const, children: byPayer("paid", "good", "PAID") },
    { id: "open", name: "Still open", cents: rest, tone: "bad" as const, children: open },
  ].filter((b) => b.cents > 0) };
}

/** What became of the refused claims, as one thread that gets thinner. */
export function DenialThread({ flow, month }: { flow: DenialFlow; month: string }) {
  const steps = [
    { name: "Refused", n: flow.denied, note: `${share(flow.denied / (flow.claims || 1), 1)} of all claims` },
    { name: "Taken up again", n: flow.reworked, note: `${flow.untouched} never touched` },
    { name: "Paid after all", n: flow.recovered, note: `${usdShort(flow.recoveredCents)} came back` },
  ];
  if (!flow.denied) return <Panel title="Refused claims"><p className="flex items-center gap-2 text-sm text-soft"><Check className="size-4 text-good" aria-hidden />No payer refused a claim of this month.</p></Panel>;
  return (
    <Panel title="What became of the refused claims" note={`Visits of ${monthName(month)}`}>
      <ol className="grid gap-4">
        {steps.map((s, i) => (
          <li key={s.name} className="grid grid-cols-[3.25rem_1fr] items-center gap-3">
            <span className="numeral text-right text-2xl">{s.n}</span>
            <span><span className="flex justify-between text-sm"><span className="font-medium">{s.name}</span><span className="text-soft">{s.note}</span></span><span aria-hidden className="stitch mt-1.5 block h-2" style={{ width: `${Math.max(3, (s.n / flow.denied) * 100)}%`, color: i ? "var(--c1)" : "var(--bad)" }} /></span>
          </li>
        ))}
      </ol>
      <p className="mt-4 border-t pt-3 text-sm text-soft">It takes {Math.round(flow.days)} days from a refusal to the money. {flow.oldestDays > 0 && `The oldest one has waited ${flow.oldestDays} days.`}</p>
    </Panel>
  );
}
