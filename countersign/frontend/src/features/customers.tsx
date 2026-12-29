"use client";

import { CircleDollarSign, Mail, Moon, Plus, Repeat, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import { Empty, Figure, Figures, Load, PageHead, Pager, PersonMark, SearchField, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { ago, num, toCents, usdRound } from "@/lib/format";
import { useSettled } from "@/lib/hooks";
import { useCan, useCustomers, useSegments, useSend } from "@/lib/queries";
import type { Segment } from "@/lib/types";
import { MessageForm } from "./message-form";

const rules = (s: Segment) => [s.min_orders > 0 && `${s.min_orders}+ orders`, s.min_spend_cents > 0 && `${usdRound(s.min_spend_cents)}+ spent`, s.quiet_days > 0 && `quiet for ${s.quiet_days} days`].filter(Boolean).join(", ");

export function CustomersPage() {
  const [q, setQ] = useState("");
  const [segment, setSegment] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<"new" | "write" | "remove" | null>(null);
  const settled = useSettled(q);
  const people = useCustomers({ q: settled, segment, page });
  const segments = useSegments().data ?? [];
  const may = useCan("approver");
  const send = useSend();
  const group = segments.find((s) => s.id === segment);
  const pick = (id: string) => { setSegment(id); setPage(0); };
  return (
    <>
      <PageHead title="Customers" note="Everyone who bought from you, on any channel.">
        {group && may && <Button size="lg" onClick={() => setOpen("write")} disabled={!group.can_mail}><Mail />Write to this group</Button>}
      </PageHead>
      <ul className="mb-5 grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))]">
        <li><Group name="Everyone" note="No rules" people={undefined} here={!segment} onClick={() => pick("")} /></li>
        {segments.map((s) => <li key={s.id}><Group name={s.name} note={rules(s)} people={s.people} here={s.id === segment} onClick={() => pick(s.id)} /></li>)}
        {may && <li><button type="button" onClick={() => setOpen("new")} className="flex h-full min-h-16 w-full items-center gap-2 rounded-xl border border-dashed border-input px-4 text-sm text-soft outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"><Plus className="size-4" />New group</button></li>}
      </ul>
      <Load q={people}>
        {(p) => (
          <div className={cn(people.isPlaceholderData && "opacity-60 transition-opacity")}>
            <Figures className="mb-4">
              <Figure icon={Users} tone="plain" label={group ? "People in this group" : "Customers"} value={num(p.totals.n)}>{group ? `${num(group.can_mail)} agreed to get email` : undefined}</Figure>
              <Figure icon={CircleDollarSign} tone="ink" label="Spent so far" value={usdRound(p.totals.spent)}>{p.totals.bought ? `${usdRound(p.totals.spent / p.totals.bought)} each` : undefined}</Figure>
              <Figure icon={Repeat} tone="brand" label="Came back" value={p.totals.bought ? `${Math.round((p.totals.back / p.totals.bought) * 100)}%` : "None yet"}>Bought more than once</Figure>
              <Figure icon={Moon} tone="warn" label="No order for 30 days" value={num(p.totals.quiet)} />
            </Figures>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <SearchField label="Name, email or city" value={q} onChange={(v) => { setQ(v); setPage(0); }} className="w-full sm:w-72" />
              {group && may && <Button variant="ghost" className="ml-auto" onClick={() => setOpen("remove")}><Trash2 />Remove group</Button>}
            </div>
            {p.customers.length === 0 ? <Empty title={settled || segment ? "Nobody matches" : "No customers yet"}>{settled || segment ? "Try another word or group." : "People show up here with their first order."}</Empty> : (
              <ListTable
                label="Customers"
                rows={p.customers}
                href={(c) => `/app/customers/${c.id}`}
                columns={[
                  { name: "Customer", cell: (c) => <span className="flex items-center gap-3"><PersonMark name={c.name} className="size-9" /><span className="min-w-0"><span className="block truncate font-medium">{c.name}</span><span className="block truncate text-soft">{c.email}</span></span></span> },
                  { name: "City", from: "md", cell: (c) => c.city },
                  { name: "Last order", from: "md", cell: (c) => <span className="whitespace-nowrap text-soft">{c.last_order_at ? ago(c.last_order_at) : "Never"}</span> },
                  { name: "Marketing email", from: "lg", cell: (c) => <Tag tone={c.marketing_ok ? "good" : "plain"}>{c.marketing_ok ? "Agreed" : "No"}</Tag> },
                  { name: "Refunds", from: "lg", right: true, cell: (c) => <span className={cn("figure", c.refunds > 1 && "font-semibold text-bad-ink")}>{c.refunds}</span> },
                  { name: "Orders", from: "md", right: true, cell: (c) => <span className="figure">{num(c.orders)}</span> },
                  { name: "Spent", right: true, cell: (c) => <span className="figure font-medium">{usdRound(c.spent_cents)}</span> },
                ]}
              />
            )}
            <Pager page={p.page} pages={p.pages} onChange={setPage} />
          </div>
        )}
      </Load>
      {open === "new" && <NewGroup onClose={() => setOpen(null)} onMade={pick} />}
      {open === "write" && group && <MessageForm path={`/segments/${group.id}/message`} to={group.name} people={group.can_mail} onClose={() => setOpen(null)} />}
      <Confirm open={open === "remove"} onClose={() => setOpen(null)} title={`Remove the group ${group?.name ?? ""}?`} action="Remove group" busy={send.isPending} onConfirm={() => send.mutate({ path: `/segments/${segment}`, method: "DELETE" }, { onSuccess: () => { setOpen(null); pick(""); toast("Group removed"); } })}>The customers in it stay.</Confirm>
    </>
  );
}

function Group({ name, note, people, here, onClick }: { name: string; note: string; people: number | undefined; here: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={here} onClick={onClick} className={cn("flex h-full min-h-16 w-full items-center justify-between gap-3 rounded-xl bg-sheet lift px-4 py-3 text-left outline-none ring-inset hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50", here && "bg-brand-soft ring-2 ring-brand hover:bg-brand-soft")}>
      <span className="min-w-0"><span className="block truncate font-medium">{name}</span><span className="block text-xs text-soft">{note}</span></span>
      {people !== undefined && <span className="numeral text-2xl">{num(people)}</span>}
    </button>
  );
}

function NewGroup({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const send = useSend<Segment>({ quiet: true });
  const f = useForm({ name: "", orders: "", spend: "", quiet: "" });
  const whole = (t: string) => (t.trim() === "" ? 0 : /^\d+$/.test(t.trim()) ? Number(t) : -1);
  const spend = f.values.spend.trim() === "" ? 0 : toCents(f.values.spend);
  return (
    <FormDialog open onClose={onClose} title="New group" note="Customers join and leave by themselves as they buy. Leave a rule empty to skip it." submit="Make group" busy={send.isPending} error={otherError(send.error, ["name"])}
      onSubmit={() => send.mutate({ path: "/segments", body: { name: f.values.name, min_orders: whole(f.values.orders), min_spend_cents: Number.isNaN(spend) ? -1 : spend, quiet_days: whole(f.values.quiet) } }, { onSuccess: (s) => { toast.success(`${s.name} is ready`); onMade(s.id); onClose(); } })}>
      <TextField label="Name" placeholder="Regulars" autoFocus error={errorOf(send.error, "name")} {...f.text("name")} />
      <TextField label="Bought at least" after="orders" inputMode="numeric" {...f.text("orders")} />
      <TextField label="Spent at least" before="$" inputMode="decimal" {...f.text("spend")} />
      <TextField label="No order for" after="days" inputMode="numeric" {...f.text("quiet")} />
    </FormDialog>
  );
}
