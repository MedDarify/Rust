"use client";

import { ArrowRight, FileSpreadsheet, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ByAgent } from "@/components/agents/parts";
import { Tag } from "@/components/shared/bits";
import { FormDialog } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { messageOf } from "@/lib/problem";
import type { ImportPlan } from "@/lib/types";
import { api } from "@/store/api";

const PARTS: Record<string, string> = { "": "Leave it out", name: "Company", city: "Town", industry: "Branch", website: "Website", contact: "Contact", job: "Job of the contact", email: "Email", phone: "Phone", address: "Address", terms: "Payment terms", note: "Note" };
const EXAMPLE = `Raison sociale;Ville;Secteur;Contact;E-mail;Téléphone;Délai de paiement;Commentaire
Chaouia Glass;Settat;Glass;Hind Amrani;hind@chaouia-glass.example;+212 5 00 61 22 10;30;Two loads a week
Nador Fish Co;Nador;Fish;Rachid Senhaji;rachid@nador-fish.example;+212 5 00 71 90 14;14;Only cold loads
Marina Market;Casablanca;Supermarkets;Youssef Lahlou;youssef@marina-market.example;+212 5 00 11 37 71;45;
Oued Sebou Wood;Kénitra;Wood;Laila Berrada;laila@sebou-wood.example;+212 5 00 34 18 27;45;Long pallets
Haouz Water;Marrakech;Drinks;Omar Ziani;omar(at)haouz-water;+212 5 00 82 45 60;30;Before 10 in the morning
`;

/** Reads a list, shows what it understood, and only then adds anybody. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [problem, setProblem] = useState("");
  const [run, { isLoading }] = api.useImportCustomersMutation();
  const [undo] = api.useUndoImportMutation();
  const look = async (f: { name: string; text: string }, own: Record<string, string>) => {
    const r = await run({ text: f.text, fields: own, apply: false });
    setProblem(r.data ? "" : messageOf(r.error));
    if (r.data) setPlan(r.data);
  };
  const open = (name: string, text: string) => {
    const f = { name, text };
    setFile(f);
    setFields({});
    setPlan(null);
    void look(f, {});
  };
  const pick = (column: string, field: string) => {
    // One column for each part: the old one is left out.
    const taken = plan?.columns.find((c) => c.field === field && c.column !== column && field);
    const next = { ...fields, [column]: field, ...(taken && { [taken.column]: "" }) };
    setFields(next);
    if (file) void look(file, next);
  };
  const apply = async () => {
    if (!file) return input.current?.click();
    const r = await run({ text: file.text, fields, apply: true });
    if (!r.data) return setProblem(messageOf(r.error));
    const batch = r.data.batch;
    onClose();
    toast.success(`${plural(r.data.fresh, "customer")} added`, { duration: 15_000, ...(batch && { action: { label: "Undo", onClick: () => void act(undo(batch), "The import is taken back") } }) });
  };
  const broken = plan?.rows.filter((r) => r.state === "BROKEN") ?? [];
  return (
    <FormDialog open wide onClose={onClose} title="Import customers" note="A list from a spreadsheet or another program, saved as CSV. You see everything before it is added." submit={!file ? "Choose a file" : plan?.fresh ? `Add ${plural(plan.fresh, "customer")}` : "Nothing to add"} busy={isLoading} error={problem || undefined} onSubmit={() => { if (!file || plan?.fresh) void apply(); }}>
      <input ref={input} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) open(f.name, await f.text()); e.target.value = ""; }} />
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-panel p-3.5">
        <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-sheet text-good"><FileSpreadsheet className="size-4.5" /></span>
        <div className="min-w-40 flex-1 text-[0.8125rem]"><p className="font-medium">{file?.name ?? "No file yet"}</p><p className="text-xs text-soft">{plan ? `${plural(plan.rows.length, "row")}, ${plural(plan.columns.length, "column")}` : "The first line needs the names of the columns"}</p></div>
        {isLoading && <Loader2 className="size-4 animate-spin text-soft" aria-label="Reading" />}
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>{file ? "Another file" : "Choose a file"}</Button>
        {!file && <Button type="button" variant="ghost" size="sm" onClick={() => open("example.csv", EXAMPLE)}>Try an example</Button>}
      </div>
      {plan && (
        <>
          <p aria-live="polite" className="flex flex-wrap gap-1.5"><Tag tone="lime">{plan.fresh} new</Tag><Tag>{plan.known} already here</Tag>{plan.broken > 0 && <Tag tone="warn">{plan.broken} cannot be added</Tag>}</p>
          <div>
            <ByAgent agent="CUSTOMER" className="mb-2">This is how the columns fit</ByAgent>
            <table className="w-full text-[0.8125rem]">
              <caption className="sr-only">Columns of your list and where they go</caption>
              <thead className="sr-only"><tr><th scope="col">Your column</th><th scope="col">Goes to</th><th scope="col">How sure</th></tr></thead>
              <tbody>
                {plan.columns.map((c) => (
                  <tr key={c.column} className="border-t">
                    <th scope="row" className="py-2 pr-3 text-left font-normal"><span className="font-medium">{c.column}</span><span className="block max-w-52 truncate text-xs text-soft">{c.example}</span></th>
                    <td className="py-2"><span className="flex items-center gap-2"><ArrowRight className="size-3.5 shrink-0 text-soft" aria-hidden /><Select value={c.field} onValueChange={(v) => pick(c.column, String(v ?? ""))} items={PARTS}><SelectTrigger aria-label={`Where ${c.column} goes`} className={cn("h-9! w-full", c.field ? "border-tint-line bg-tint dark:bg-tint" : "bg-sheet")}><SelectValue /></SelectTrigger><SelectContent>{Object.entries(PARTS).map(([k, name]) => <SelectItem key={k} value={k}>{name}</SelectItem>)}</SelectContent></Select></span></td>
                    <td className={cn("figure w-14 py-2 pl-3 text-right text-xs", c.field && c.sure < 80 ? "text-warn-ink" : "text-soft")}>{c.field ? `${c.sure}%` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {broken.length > 0 && <div className="rounded-xl bg-warn-soft p-3.5 text-[0.8125rem] text-warn-ink"><p className="font-medium">These rows stay out</p><ul className="mt-1 grid gap-0.5">{broken.slice(0, 5).map((r) => <li key={r.line}>Line {r.line}, {r.name || "no name"}: {r.problem}</li>)}{broken.length > 5 && <li>and {broken.length - 5} more</li>}</ul></div>}
          <p className="text-xs text-soft">Nobody is added twice, and you can take the whole import back.</p>
        </>
      )}
    </FormDialog>
  );
}
