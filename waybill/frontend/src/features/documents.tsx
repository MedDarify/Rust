"use client";

import { ArrowDownToLine, FileText, FileUp, Send } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ByAgent } from "@/components/agents/parts";
import { Choices, Empty, Filter, Load, Pager, Panel, SearchField, StateTag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { act } from "@/lib/act";
import { bytes, mad, plural } from "@/lib/format";
import { useCan, useNow, useParam, useSearchText } from "@/lib/hooks";
import { PAPER, PAPER_STATE, picks } from "@/lib/names";
import { ago, when } from "@/lib/time";
import type { Paper, Papers } from "@/lib/types";
import { api } from "@/store/api";

const SIZE = 25;
const KINDS = ["", "MISSING", "PROOF", "INVOICE", "ORDER", "NOTE", "TEMPERATURE"] as const;
const SHORT: Record<string, string> = { "": "All", MISSING: "Missing", PROOF: "Signed notes", INVOICE: "Invoices", ORDER: "Orders", NOTE: "Delivery notes", TEMPERATURE: "Temperature" };

export function Documents() {
  const can = useCan();
  const { typed, setTyped, calm } = useSearchText();
  const [kind, setKind] = useParam<(typeof KINDS)[number]>("kind", "", KINDS);
  const [customer, setCustomer] = useParam("customer", "");
  const [page, setPage] = useParam("page", "1");
  const [open, setOpen] = useState<"upload" | Paper | null>(null);
  const n = Math.max(1, Number(page) || 1);
  const { data: customers } = api.useCustomersQuery({ size: 200 });
  const q = api.usePapersQuery({ q: calm, customer, ...(kind === "MISSING" ? { state: "MISSING" } : { kind }), page: n, size: SIZE });
  const tally = (key: string) => q.data?.tallies.find((t) => t.key === key)?.count ?? 0;
  const all = q.data?.tallies.reduce((sum, t) => sum + t.count, 0) ?? 0;
  return (
    <Page crumbs={[{ name: "Agents and numbers" }, { name: "Documents" }]} title="Documents" note="Every order, note and invoice, next to the load it belongs to." actions={can("paper") && <Button onClick={() => setOpen("upload")}><FileUp />Add a file</Button>}>
      <Load q={q} rows={4}>
        {(d) => (
          <>
            {tally("MISSING") > 0 && kind !== "MISSING" && !calm && <MissingBar data={d} n={tally("MISSING")} onShow={() => { setKind("MISSING"); setPage("1"); }} />}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Choices label="Kind" value={kind} onChange={(k) => { setKind(k); setPage("1"); }} options={KINDS.map((k) => ({ value: k, label: SHORT[k], count: k ? tally(k) : all }))} />
              <SearchField label="Shipment, customer, driver" value={typed} onChange={(v) => { setTyped(v); if (page !== "1") setPage("1"); }} className="w-60 max-sm:w-full 2xl:ml-auto" />
              <Filter label="Customer" value={customer} onChange={(c) => { setCustomer(c); setPage("1"); }} all="All customers" options={(customers?.customers ?? []).map((c) => ({ value: c.id, label: c.name }))} />
            </div>
            {d.papers.length ? <PaperList key={`${kind} ${n}`} papers={d.papers} onOpen={setOpen} ask={kind === "MISSING" && can("paper")} /> : <Empty title={kind === "MISSING" ? "No paper is missing" : "Nothing fits"}>{kind === "MISSING" ? "Every delivered load has its signed note." : "Try another word or fewer filters."}</Empty>}
            <Pager page={n} pages={Math.ceil(d.total / SIZE)} onChange={(p) => setPage(String(p))} />
          </>
        )}
      </Load>
      {open === "upload" && <UploadDialog onClose={() => setOpen(null)} />}
      {open && open !== "upload" && <Viewer paper={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}

/** The one thing on this page that costs money: notes that hold back an invoice. */
function MissingBar({ data, n, onShow }: { data: Papers; n: number; onShow: () => void }) {
  return (
    <Panel tone="agent" className="mb-4 flex flex-wrap items-center justify-between gap-3 py-3.5 sm:py-3.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1"><ByAgent agent="CUSTOMER">Customer Agent</ByAgent><p className="text-[0.8125rem]">{plural(n, "signed note")} {n === 1 ? "is" : "are"} missing. Invoices over <span className="figure font-medium">{mad(data.holds)}</span> wait for {n === 1 ? "it" : "them"}.</p></div>
      <Button variant="dark" size="sm" onClick={onShow}>Show {n === 1 ? "it" : "them"}</Button>
    </Panel>
  );
}

function PaperList({ papers, onOpen, ask }: { papers: Paper[]; onOpen: (p: Paper) => void; ask: boolean }) {
  const now = useNow();
  const [send, { isLoading }] = api.useAskPapersMutation();
  const free = papers.filter((p) => p.state === "MISSING");
  return (
    <>
      {ask && free.length > 0 && <div className="mb-3 flex items-center justify-between gap-3 text-[0.8125rem] text-soft"><span>{plural(free.length, "driver")} on this page {free.length === 1 ? "was" : "were"} not asked yet.</span><Button variant="dark" size="sm" disabled={isLoading} onClick={() => act(send(free.map((p) => p.id)), `Asked for ${plural(free.length, "paper")}`)}><Send />Ask {free.length === 1 ? "the driver" : "all of them"}</Button></div>}
      <div className="overflow-hidden rounded-2xl bg-panel p-1.5">
        <table className="w-full text-[0.8125rem]">
          <caption className="sr-only">Documents</caption>
          <thead className="text-left text-xs text-soft"><tr>{["Document", "Shipment", "Customer", "Driver", "Date", "State"].map((h, i) => <th key={h} scope="col" className={cn("h-10 px-3 font-medium", i === 0 && "pl-3.5", (i === 2 || i === 4) && "max-md:hidden", i === 3 && "max-xl:hidden", i === 5 && "text-right")}>{h}</th>)}</tr></thead>
          <tbody className="[&>tr:first-child>td:first-child]:rounded-tl-xl [&>tr:first-child>td:last-child]:rounded-tr-xl [&>tr:last-child>td:first-child]:rounded-bl-xl [&>tr:last-child>td:last-child]:rounded-br-xl">
            {papers.map((p) => (
              <tr key={p.id} className="bg-sheet hover:bg-muted [&:not(:last-child)>td]:border-b">
                <td className="h-13 w-full max-w-0 py-2 pr-3 pl-3.5 md:w-auto md:max-w-72">
                  <span className="flex items-center gap-3"><span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-lg", p.bytes > 0 ? "bg-panel text-soft" : "bg-bad-soft text-bad-ink")}><FileText className="size-4" /></span>
                    <span className="min-w-0 leading-snug">{p.bytes > 0 && p.state === "READY" ? <button type="button" onClick={() => onOpen(p)} className="ring-focus block max-w-full truncate rounded-sm text-left font-medium underline-offset-4 hover:underline">{PAPER[p.kind] ?? p.kind}</button> : <span className="block truncate font-medium">{PAPER[p.kind] ?? p.kind}</span>}<span className="block truncate text-xs text-soft">{p.state === "READY" ? bytes(p.bytes) : p.note || (p.holds ? `holds back ${mad(p.holds)}` : "not here yet")}</span></span></span>
                </td>
                <td className="figure px-3 py-2 whitespace-nowrap"><Link href={`/app/shipments/${p.shipment}`} className="ring-focus rounded-sm underline underline-offset-4">{p.shipment}</Link></td>
                <td className="px-3 py-2 max-md:hidden">{p.customer}</td>
                <td className="px-3 py-2 max-xl:hidden">{p.driver || <span className="text-soft">nobody yet</span>}</td>
                <td className="figure px-3 py-2 whitespace-nowrap text-soft max-md:hidden">{now ? (p.state === "READY" ? when(p.at) : `for ${ago(p.at, now).replace(" ago", "")}`) : ""}</td>
                <td className="py-2 pr-3.5 pl-3 text-right"><StateTag of={PAPER_STATE} value={p.state} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The file itself, without leaving the list. */
function Viewer({ paper: p, onClose }: { paper: Paper; onClose: () => void }) {
  const url = `/api/papers/${p.id}/file`;
  const picture = /\.(png|jpe?g|webp)$/i.test(p.name);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[min(56rem,calc(100dvh-2rem))] flex-col gap-3 p-4 sm:max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3 pr-10"><div className="min-w-0"><DialogTitle className="truncate text-lg font-semibold">{PAPER[p.kind] ?? p.kind}</DialogTitle><DialogDescription>{p.shipment} for {p.customer}, {when(p.at)}</DialogDescription></div><Button variant="outline" size="sm" nativeButton={false} render={<a href={`${url}?save=1`} download />}><ArrowDownToLine />Save</Button></div>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private file from our own server, in any size */}
        {picture ? <div className="min-h-0 flex-1 overflow-auto rounded-xl bg-panel"><img src={url} alt={`${PAPER[p.kind]} of ${p.shipment}`} className="mx-auto" /></div> : <iframe src={`${url}#toolbar=0&view=FitH`} title={`${PAPER[p.kind]} of ${p.shipment}`} className="min-h-0 flex-1 rounded-xl border bg-panel" />}
      </DialogContent>
    </Dialog>
  );
}

export function UploadDialog({ onClose, shipment = "" }: { onClose: () => void; shipment?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [missing, setMissing] = useState(false);
  const { values: v, set, text } = useForm({ shipment, kind: "PROOF" });
  const [send, { isLoading, error }] = api.useUploadMutation();
  const take = (f?: File | null) => { if (f) { setFile(f); setMissing(false); const found = /WB-?(\d{4,6})/i.exec(f.name); if (found && !v.shipment) set("shipment", `WB-${found[1]}`); } };
  return (
    <FormDialog open onClose={onClose} title="Add a file" note="A PDF or a photo of up to 5 MB." submit="Add the file" busy={isLoading} error={otherError(error, ["shipment", "kind", "data", "file"])} onSubmit={async () => {
      if (!file) return setMissing(true);
      const r = await send({ file, shipment: v.shipment.trim().toUpperCase(), kind: v.kind });
      if (r.data) { toast.success(`${PAPER[r.data.kind]} is with ${r.data.shipment}`); onClose(); }
    }}>
      <input ref={input} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      <div>
        <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }} className={cn("ring-focus grid w-full justify-items-center gap-1 rounded-xl border border-dashed border-input px-4 py-7 text-center text-sm", over && "border-[var(--c1)] bg-tint")}>
          <FileUp aria-hidden className="mb-1 size-5 text-soft" /><span className="font-medium">{file ? file.name : "Choose a file, or drop it here"}</span><span className="text-xs text-soft">{file ? `${bytes(file.size)}, press to pick another one` : "The number in its name fills in the shipment"}</span>
        </button>
        {(missing || errorOf(error, "data", "file")) && <p role="alert" className="mt-1.5 text-sm text-destructive">{missing ? "Choose a file first." : errorOf(error, "data", "file")}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Shipment" placeholder="WB-46475" {...text("shipment")} error={errorOf(error, "shipment")} /><PickField label="What is it?" value={v.kind} onChange={(k) => set("kind", k)} options={picks(PAPER).filter((x) => x.value !== "LICENCE")} error={errorOf(error, "kind")} /></div>
    </FormDialog>
  );
}
