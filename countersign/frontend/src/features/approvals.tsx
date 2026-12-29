"use client";

import { ArrowLeft, Check, CheckCheck, CircleDollarSign, Hourglass, ShieldAlert, ShieldCheck, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import { ShelfChart } from "@/components/charts/charts";
import { Choices, Empty, Load, Loading, PageHead, Row, Tag, Tile, type TileTone } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, TextField } from "@/components/shared/form";
import { amountOf, Checks, impactOf, SIGN, SignatureLine, SlipMark, SlipState } from "@/components/slip/parts";
import { useSign, type Edits } from "@/components/slip/use-sign";
import { Button } from "@/components/ui/button";
import { ago, dateTime, fromCents, num, plural, toCents, usd } from "@/lib/format";
import { useWide } from "@/lib/hooks";
import { AGENT_KINDS, AGENTS } from "@/lib/names";
import { useCan, useMe, useSend, useSlip, useSlips } from "@/lib/queries";
import type { AgentKind, Slip, SlipDetail } from "@/lib/types";

export function ApprovalsPage() {
  return <Suspense fallback={<Loading />}><Approvals /></Suspense>;
}

function Approvals() {
  const params = useSearchParams();
  const router = useRouter();
  const done = params.get("view") === "done";
  const picked = params.get("slip") || undefined;
  const [agent, setAgent] = useState<AgentKind | "all">("all");
  const slips = useSlips(done);
  const may = useCan("approver");
  const safe = useSend<{ signed: number; failed: number; left: number }>();
  const all = useMemo(() => slips.data ?? [], [slips.data]);
  const shown = useMemo(() => all.filter((s) => agent === "all" || s.agent === agent), [all, agent]);
  // On a wide screen something is always open. On a phone the list comes first.
  const wide = useWide();
  const current = picked ?? (wide ? shown[0]?.id : undefined);
  const go = useCallback((slip?: string, view = done) => {
    const q = new URLSearchParams();
    if (view) q.set("view", "done");
    if (slip) q.set("slip", slip);
    router.replace(`/app/approvals${q.size ? `?${q}` : ""}`, { scroll: false });
  }, [done, router]);

  // J and K move through the list, like in a mail app.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, [role=dialog], [role=menu], [role=listbox]")) return;
      const step = e.key === "j" ? 1 : e.key === "k" ? -1 : 0;
      if (!step) return;
      const next = shown[shown.findIndex((s) => s.id === current) + step];
      if (next) {
        go(next.id);
        document.getElementById(`slip-${next.id}`)?.scrollIntoView({ block: "nearest" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, current, go]);

  const fit = all.filter((s) => s.fits).length;
  const count = (k: AgentKind) => all.filter((s) => s.agent === k).length;
  return (
    <>
      <div className={cn(picked && "max-lg:hidden")}>
        <PageHead title="Approvals" note={done ? "The last 60 slips. You can undo one for 24 hours." : all.length ? `${plural(all.length, "slip")} waiting. ${fit} fit your limits.` : undefined}>
          {!done && may && fit > 0 && (
            <Button size="lg" variant="outline" disabled={safe.isPending} onClick={() => safe.mutate({ path: "/decisions/sign-safe" }, { onSuccess: (r) => { toast.success(`Signed ${plural(r.signed, "slip")}`, { description: r.left ? `${r.left} still need a closer look.` : undefined }); go(undefined); } })}>
              <CheckCheck />Sign the {fit} that fit
            </Button>
          )}
          <Choices label="Which slips" value={done ? "done" : "waiting"} onChange={(v) => go(undefined, v === "done")} options={[{ value: "waiting", label: "Waiting" }, { value: "done", label: "Done" }]} />
        </PageHead>
        <Choices
          className="mb-4"
          label="Agent"
          value={agent}
          onChange={(v) => { setAgent(v); go(undefined); }}
          options={[{ value: "all" as const, label: "All", count: all.length }, ...AGENT_KINDS.filter((k) => count(k) || k === agent).map((k) => ({ value: k, label: AGENTS[k].name, count: count(k) }))]}
        />
      </div>
      <Load q={slips}>
        {() => shown.length === 0 && !picked ? (
          <Empty title={done ? "No slips signed yet" : "The pile is empty"} action={!done && <Button variant="outline" nativeButton={false} render={<Link href="/app/agents" />}>See what the agents are doing</Button>}>
            {done ? "Slips you sign or send back are kept here." : "Everything is signed. Agents keep checking and put new slips here."}
          </Empty>
        ) : (
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
            <ul className={cn("grid gap-1.5 rounded-xl bg-sheet p-2.5 lift lg:sticky lg:top-21 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto", picked && "max-lg:hidden")} aria-label="Slips">
              {shown.map((s) => <Item key={s.id} slip={s} here={s.id === current} onPick={() => go(s.id)} />)}
              {!done && <li className="px-2 py-1.5 text-xs text-soft max-lg:hidden">J and K move, S signs, R sends back.</li>}
            </ul>
            <div className={cn(!picked && "max-lg:hidden")}>
              <button type="button" onClick={() => go(undefined)} className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-lg text-sm text-soft outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"><ArrowLeft className="size-4" />All slips</button>
              {current && <Detail key={current} id={current} onDone={() => { const i = shown.findIndex((s) => s.id === current); go(wide && !done ? (shown[i + 1] ?? shown[i - 1])?.id : undefined); }} />}
            </div>
          </div>
        )}
      </Load>
    </>
  );
}

function Item({ slip, here, onPick }: { slip: Slip; here: boolean; onPick: () => void }) {
  return (
    <li id={`slip-${slip.id}`}>
      <button
        type="button"
        onClick={onPick}
        aria-current={here ? "true" : undefined}
        className={cn("flex w-full items-start gap-3 rounded-lg border p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50", here ? "border-line lg:border-brand-line lg:bg-brand-soft" : "border-line hover:bg-muted")}
      >
        <SlipMark slip={slip} className="size-10 rounded-lg" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-soft">{AGENTS[slip.agent].name} agent, {ago(slip.decided_at ?? slip.created_at)}</span>
          <span className="line-clamp-2 text-sm leading-snug font-semibold">{slip.title}</span>
          <span className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1"><span className="figure text-xs text-soft">{amountOf(slip)}</span><SlipState slip={slip} /></span>
        </span>
      </button>
    </li>
  );
}

function Detail({ id, onDone }: { id: string; onDone: () => void }) {
  const q = useSlip(id);
  return <Load q={q} rows={2}>{(d) => <Full d={d} onDone={onDone} />}</Load>;
}

/** What can be changed on a slip before signing it, as text while it is being typed. */
function firstText(s: Slip) {
  const p = s.payload;
  if (s.kind === "reorder") return String(p.quantity);
  if (s.kind === "price") return fromCents(p.to_cents ?? 0);
  if (s.kind === "refund") return fromCents(p.amount_cents ?? 0);
  return p.description ?? "";
}

function Full({ d, onDone }: { d: SlipDetail; onDone: () => void }) {
  const { slip: s, more } = d;
  const p = s.payload;
  const me = useMe().data;
  const may = useCan("approver");
  const sign = useSign();
  const send = useSend({ quiet: true });
  const [text, setText] = useState(() => firstText(s));
  const [signed, setSigned] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const waiting = s.status === "waiting";
  const cents = toCents(text);
  const qty = /^\d+$/.test(text) ? Number(text) : 0;
  const changed = text !== firstText(s);
  const edits: Edits | undefined = !changed ? undefined : s.kind === "reorder" ? { quantity: qty } : s.kind === "price" ? { price_cents: cents } : s.kind === "refund" ? { amount_cents: cents } : { description: text };
  const wrong = changed && (s.kind === "reorder" ? qty < 1 && "Enter a whole number above zero." : s.kind === "price" || s.kind === "refund" ? !(cents > 0) && "Enter an amount, like 45 or 45.50." : s.kind === "describe" && !text.trim() && "Write a description first.");
  const doSign = () => {
    if (signed || wrong) return;
    setSigned(true);
    sign.mutate({ slip: s, edits }, { onSuccess: onDone, onError: () => setSigned(false) });
  };
  // Always the newest version, so the key handler below can be set up once.
  const latest = useRef(doSign);
  useEffect(() => { latest.current = doSign; });
  useEffect(() => {
    if (!waiting || !may) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || t.closest("input, textarea, [role=dialog], [role=menu], [role=listbox]")) return;
      if (e.key === "s") latest.current();
      if (e.key === "r") { e.preventDefault(); setRejecting(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [waiting, may]);

  const impact = impactOf(s);
  const lead = p.lead_days ?? 0;
  const shelf = more.shelf;
  const plan = shelf && s.kind === "reorder" ? withDelivery(shelf, lead, qty) : undefined;
  const margin = more.product && s.kind === "price" && cents > 0 ? Math.round(((cents - more.product.cost_cents) / cents) * 100) : null;

  return (
    <article className="rounded-xl bg-sheet lift">
      <header className="p-4 pb-0 sm:p-6 sm:pb-0">
        <div className="flex items-start gap-4">
          <SlipMark slip={s} className="size-13 rounded-lg" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-soft">{AGENTS[s.agent].name} agent, {ago(s.created_at)}</p>
            <h2 className="text-xl leading-7 font-semibold tracking-tight sm:text-2xl sm:leading-8">{s.title}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5"><SlipState slip={s} />{s.kind !== "hold" && <Tag>{s.confidence}% sure</Tag>}</div>
          </div>
        </div>
        <p className="mt-4 max-w-[72ch] text-soft">{s.summary}</p>
        <dl className="mt-4 grid gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
          {s.kind === "reorder" && more.pace ? <Fact icon={Hourglass} tone="brand" label="Stock lasts" value={`${Math.floor((more.product?.on_hand ?? 0) / more.pace)} to ${Math.floor(((more.product?.on_hand ?? 0) + (more.product?.inbound ?? 0) + qty) / more.pace)} days`} /> : null}
          <Fact icon={CircleDollarSign} tone="ink" label={s.kind === "price" ? "Price" : s.kind === "hold" || s.kind === "reorder" ? "Order total" : "Amount"} value={s.kind === "reorder" ? usd(qty * (p.unit_cost_cents ?? 0)) : amountOf(s)} />
          {impact && <Fact icon={ShieldCheck} tone="warn" label={impact.label} value={impact.value} />}
          {s.kind === "hold" && <Fact icon={ShieldAlert} tone="warn" label="Risk score" value={`${s.confidence} of 100`} />}
        </dl>
      </header>

      <div className="grid gap-4 p-4 sm:p-6">
        {waiting && s.kind !== "hold" && s.kind !== "size_guide" && (
          <section aria-label="Change before signing" className="max-w-md">
            {s.kind === "describe" ? (
              <AreaField label="Description" rows={5} value={text} disabled={!may} error={wrong || errorOf(sign.error, "description")} onChange={(e) => setText(e.target.value)} />
            ) : (
              <TextField
                label={s.kind === "reorder" ? "Units to order" : s.kind === "price" ? "New price" : "Amount to refund"}
                inputMode={s.kind === "reorder" ? "numeric" : "decimal"}
                before={s.kind === "reorder" ? undefined : "$"}
                value={text}
                disabled={!may}
                error={wrong || errorOf(sign.error, s.kind === "reorder" ? "quantity" : s.kind === "price" ? "price_cents" : "amount")}
                hint={s.kind === "reorder" ? `${usd(p.unit_cost_cents ?? 0)} each from ${p.supplier}, about ${lead} days to deliver` : margin !== null ? `Leaves a ${margin}% margin before channel fees` : undefined}
                onChange={(e) => setText(e.target.value)}
              />
            )}
          </section>
        )}
        {shelf && s.kind === "reorder" && (
          <section className="rounded-lg border p-4">
            <h3 className="mb-2 font-semibold">Units on the shelf, next 28 days</h3>
            <ShelfChart without={shelf.without} withPlan={waiting ? plan : undefined} lands={waiting ? { day: lead, qty } : undefined} />
            {more.product && <p className="mt-2 text-sm text-soft">{num(more.product.on_hand)} on the shelf now{more.product.inbound ? `, ${num(more.product.inbound)} on the way` : ""}, selling {more.pace?.toFixed(1)} a day.</p>}
          </section>
        )}
        {s.kind === "refund" && p.note && <blockquote className="rounded-lg bg-muted p-4">{p.note}<footer className="mt-1 text-sm text-soft">{p.reason}, order {p.order_number}</footer></blockquote>}
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <section className="rounded-lg border p-4"><h3 className="mb-1 font-semibold">Your limits</h3><Checks checks={s.checks} /></section>
          <section className="rounded-lg border p-4">
            <h3 className="mb-3 font-semibold">How the agent got here</h3>
            <ol className="grid gap-2.5 text-sm">{s.reasoning.map((r, i) => <li key={i} className="flex gap-2.5"><span className="figure grid size-5 shrink-0 place-items-center rounded-full bg-secondary text-xs font-medium">{i + 1}</span><span className="min-w-0">{r}</span></li>)}</ol>
          </section>
        </div>
        {!waiting && (
          <dl className="rounded-lg border px-4 py-1.5">
            <Row label={s.status === "rejected" ? "Sent back by" : "Signed by"}>{s.decided_by ?? "Nobody"}</Row>
            {s.decided_at && <Row label="When">{dateTime(s.decided_at)}</Row>}
            {s.reject_reason && <Row label="Why">{s.reject_reason}</Row>}
          </dl>
        )}
        <SubjectLink s={s} />
      </div>

      <footer className={cn("flex flex-wrap items-end gap-2 rounded-b-xl border-t bg-sheet p-3 sm:px-6 sm:py-4", waiting && "sticky bottom-16 z-10 lg:bottom-0")}>
        {waiting ? (
          <>
            <SignatureLine name={me?.user.name ?? ""} signed={signed} className="mr-2 min-w-40 flex-1 max-sm:basis-full" />
            {may ? (
              <>
                <Button size="lg" variant="outline" className="max-sm:flex-1" disabled={signed} onClick={() => setRejecting(true)}>Send back</Button>
                <Button size="lg" className={cn("max-sm:flex-[1.6]", signed && "disabled:opacity-100")} disabled={signed || !!wrong} onClick={doSign}><Check />{signed ? "Signed" : changed ? `${SIGN[s.kind]} with changes` : SIGN[s.kind]}</Button>
              </>
            ) : <p className="pb-1 text-sm text-soft">Your role can look but not sign.</p>}
          </>
        ) : (
          <>
            <SignatureLine name={s.status === "rejected" ? "" : (s.decided_by ?? "")} signed={s.status === "approved"} className="flex-1" />
            {may && s.status !== "undone" && s.decided_at && <UndoButton slip={s} hours={d.undo_hours} onDone={onDone} />}
          </>
        )}
      </footer>

      <FormDialog
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Send this slip back?"
        note={s.kind === "refund" ? "The refund request is declined. The agent won't ask again." : "Nothing changes in your store. The agent waits 3 days before it asks again."}
        submit="Send back"
        danger
        busy={send.isPending}
        error={otherError(send.error, ["reason"])}
        onSubmit={() => send.mutate({ path: `/decisions/${s.id}/reject`, body: { reason } }, { onSuccess: () => { setRejecting(false); toast("Sent back"); onDone(); } })}
      >
        <AreaField label="Why?" value={reason} autoFocus placeholder="Too early, we get a better price in January" error={errorOf(send.error, "reason")} onChange={(e) => setReason(e.target.value)} />
      </FormDialog>
    </article>
  );
}

function withDelivery(shelf: NonNullable<SlipDetail["more"]["shelf"]>, day: number, qty: number) {
  let left = shelf.on_hand;
  return shelf.without.map((_, i) => {
    if (i) left = Math.max(0, left - shelf.pace);
    for (const [d, q] of shelf.coming) if (d === i) left += q;
    if (i === day) left += qty;
    return Math.round(left);
  });
}

const Fact = ({ icon, tone, label, value }: { icon: LucideIcon; tone: TileTone; label: string; value: string }) => (
  <div className="flex items-center gap-3 rounded-lg bg-muted p-3"><Tile icon={icon} tone={tone} /><div className="min-w-0"><dt className="text-xs text-soft">{label}</dt><dd className="numeral text-xl leading-7">{value}</dd></div></div>
);

function SubjectLink({ s }: { s: Slip }) {
  const [href, name] = s.kind === "hold" ? [`/app/orders/${s.subject_id}`, "Open the order"] : s.kind === "refund" ? [`/app/orders/${s.payload.order_id}`, "Open the order"] : s.subject_id ? [`/app/products/${s.subject_id}`, "Open the product"] : ["/app/products", "Open products"];
  return <Link href={href} className="justify-self-start text-sm font-medium text-brand underline-offset-4 hover:underline">{name}</Link>;
}

function UndoButton({ slip, hours, onDone }: { slip: Slip; hours: number; onDone: () => void }) {
  const undo = useSend();
  const [now] = useState(() => Date.now());
  if (now - new Date(slip.decided_at!).getTime() > hours * 3_600_000) return <p className="text-sm text-soft">Too old to undo.</p>;
  return <Button size="lg" variant="outline" disabled={undo.isPending} onClick={() => undo.mutate({ path: `/decisions/${slip.id}/undo` }, { onSuccess: () => { toast("Undone. The slip is back on the pile."); onDone(); } })}><Undo2 />Undo</Button>;
}
