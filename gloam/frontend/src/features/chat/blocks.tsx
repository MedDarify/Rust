"use client";

import { Download, FileText, FolderPlus, PencilLine } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { cn } from "cn";
import { AXIS, GRID, Legend, NumberTable, Tip, tip } from "@/components/charts/parts";
import { Choices } from "@/components/shared/bits";
import { Picture, save, savePicture } from "@/components/three/picture";
import { Button } from "@/components/ui/button";
import type { Block, ChartBlock, ChartRow, DocBlock, DraftBlock, PictureBlock, Recipe, TableBlock } from "@/gen/views";
import { act } from "@/lib/act";
import { inUnit } from "@/lib/format";
import { messageOf } from "@/lib/problem";
import { api } from "@/store/api";

const csv = (rows: (string | number)[][]) => new Blob([rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replaceAll('"', '""')}"` : c)).join(",")).join("\n")], { type: "text/csv" });
const fileName = (title: string, end: string) => `${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "table"}.${end}`;

function Frame({ title, note, action, children, className }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <motion.figure initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }} className={cn("min-w-0 rounded-2xl border bg-sheet p-4", className)}>
      <figcaption className="mb-3 flex flex-wrap items-start justify-between gap-3"><span className="min-w-0"><span className="block font-medium">{title}</span>{note && <span className="mt-0.5 block text-[0.8125rem] text-soft">{note}</span>}</span><span className="flex items-center gap-1">{action}</span></figcaption>
      {children}
    </motion.figure>
  );
}

function ChartCard({ block }: { block: ChartBlock }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const { rows, unit, names, form } = block;
  const [one, two] = names;
  const say = (n: number | undefined) => (n === undefined ? "" : inUnit(n, unit));
  const Box = tip<ChartRow>((d) => <Tip title={d.key} lines={[{ name: one, value: say(d.value), color: "var(--c1)" }, ...(two && d.other !== undefined ? [{ name: two, value: say(d.other), color: "var(--c2)" }] : []), ...(d.gap !== undefined ? [{ name: "Difference", value: `${d.gap > 0 ? "+" : "−"}${Math.abs(d.gap * 100).toFixed(0)}%` }] : [])]} />);
  const gaps = rows.some((r) => r.gap !== undefined);
  const table = { head: ["", one, ...(two ? [two] : []), ...(gaps ? ["Difference"] : [])], rows: rows.map((r) => [r.key, say(r.value), ...(two ? [say(r.other)] : []), ...(gaps ? [r.gap === undefined ? "" : `${(r.gap * 100).toFixed(1)}%`] : [])]) };
  const lying = form === "bar" && (rows.length > 7 || rows.some((r) => r.key.length > 13));
  const longest = Math.min(150, 24 + Math.max(...rows.map((r) => r.key.length)) * 6.6);
  const value = { ...AXIS, tickFormatter: (n: number) => inUnit(n, unit, true) };
  return (
    <Frame
      title={block.title}
      note={block.note}
      action={
        <>
          <Choices label="How to show it" value={view} onChange={setView} options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />
          <Button variant="ghost" size="icon-sm" title="Save the numbers as CSV" onClick={() => save(csv([["Name", one, ...(two ? [two] : [])], ...rows.map((r) => [r.key, r.value, ...(two ? [r.other ?? ""] : [])])]), fileName(block.title, "csv"))}><Download /><span className="sr-only">Save the numbers as CSV</span></Button>
        </>
      }
    >
      {view === "table" ? <NumberTable caption={block.title} {...table} hidden={false} /> : (
        <>
          {two && <Legend className="mb-3" items={[{ name: one, color: "var(--c1)" }, { name: two, color: "var(--c2)" }]} />}
          <div style={{ height: lying ? Math.max(180, rows.length * (two ? 44 : 34) + 30) : 240 }}>
            <ResponsiveContainer>
              {form === "line" ? (
                <LineChart data={rows} margin={{ left: 0, right: 12, top: 8 }}>
                  <CartesianGrid {...GRID} /><XAxis dataKey="key" {...AXIS} minTickGap={24} /><YAxis {...value} width={58} domain={["auto", "auto"]} /><Tooltip content={Box} cursor={{ stroke: "var(--quiet)" }} />
                  <Line dataKey="value" name={one} stroke="var(--c1)" strokeWidth={2} dot={rows.length < 14 ? { r: 4, fill: "var(--c1)", stroke: "var(--sheet)", strokeWidth: 2 } : false} activeDot={{ r: 5 }} animationDuration={900} />
                  {two && <Line dataKey="other" name={two} stroke="var(--c2)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} animationDuration={900} />}
                </LineChart>
              ) : (
                <BarChart data={rows} layout={lying ? "vertical" : "horizontal"} margin={{ left: 0, right: 12, top: 8 }} barGap={2} barCategoryGap="26%">
                  <CartesianGrid stroke="var(--line)" vertical={lying} horizontal={!lying} />
                  {lying ? <><XAxis type="number" {...value} /><YAxis type="category" dataKey="key" {...AXIS} width={longest} /></> : <><XAxis dataKey="key" {...AXIS} interval={0} /><YAxis {...value} width={58} /></>}
                  <Tooltip content={Box} cursor={{ fill: "var(--panel)" }} />
                  <Bar dataKey="value" name={one} fill="var(--c1)" radius={lying ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={44} animationDuration={700}>{rows.map((r) => <Cell key={r.key} />)}</Bar>
                  {two && <Bar dataKey="other" name={two} fill="var(--c2)" radius={lying ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={44} animationDuration={700} animationBegin={120} />}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
          <NumberTable caption={block.title} {...table} />
        </>
      )}
    </Frame>
  );
}

function TableCard({ block }: { block: TableBlock }) {
  return (
    <Frame title={block.title} action={<Button variant="ghost" size="icon-sm" title="Save as CSV" onClick={() => save(csv([block.head, ...block.rows]), fileName(block.title, "csv"))}><Download /><span className="sr-only">Save as CSV</span></Button>}>
      <div className="quiet-scroll max-h-96 overflow-auto rounded-lg border" tabIndex={0}>
        <table className="w-full text-sm">
          <caption className="sr-only">{block.title}</caption>
          <thead className="sticky top-0 bg-popover text-left text-xs text-soft shadow-[0_1px_0_var(--line)]"><tr>{block.head.map((h, i) => <th key={i} scope="col" className={cn("px-3 py-2 font-medium whitespace-nowrap", block.numeric[i] && "text-right")}>{h}</th>)}</tr></thead>
          <tbody>{block.rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className={cn("px-3 py-2", block.numeric[j] && "figure text-right")}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </Frame>
  );
}

/** A document, only to read. */
export function DocText({ blocks, className }: { blocks: DocBlock[]; className?: string }) {
  return (
    <div className={cn("grid gap-2 text-[0.9375rem] leading-relaxed", className)}>
      {blocks.map((b) =>
        b.type === "title" ? <h3 key={b.id} className="display mb-1 text-[1.375rem]">{b.text}</h3>
        : b.type === "heading" ? <h4 key={b.id} className="mt-2 font-semibold">{b.text}</h4>
        : b.type === "bullet" ? <p key={b.id} className="flex gap-2.5"><span aria-hidden className="mt-[0.65em] size-1.5 shrink-0 rounded-full bg-soft" />{b.text}</p>
        : b.type === "todo" ? <p key={b.id} className={cn("flex gap-2.5", b.done && "text-soft line-through")}><span aria-hidden className={cn("mt-1 size-4 shrink-0 rounded-[5px] border", b.done && "border-transparent bg-brand")} />{b.text}</p>
        : b.type === "note" ? <p key={b.id} className="rounded-xl bg-well px-3.5 py-2.5 text-sm">{b.text}</p>
        : <p key={b.id} className="whitespace-pre-line">{b.text}</p>,
      )}
    </div>
  );
}

function DraftCard({ block, chatId }: { block: DraftBlock; chatId?: string }) {
  const [add, { isLoading }] = api.useAddDocMutation();
  const router = useRouter();
  return (
    <Frame
      title={block.title}
      action={chatId && (
        <Button size="sm" disabled={isLoading} onClick={async () => {
          try {
            router.push(`/app/documents/${(await add({ title: block.title, blocks: block.blocks, chatId }).unwrap()).id}`);
          } catch (e) {
            toast.error(messageOf(e));
          }
        }}><PencilLine />Open as a document</Button>
      )}
    >
      <div className="quiet-scroll max-h-[28rem] overflow-y-auto rounded-xl bg-well/60 p-4" tabIndex={0}><DocText blocks={block.blocks.filter((b) => b.type !== "title" || b.text !== block.title)} /></div>
    </Frame>
  );
}

function PictureCard({ block, own }: { block: PictureBlock; own: boolean }) {
  const [keep] = api.useKeepPictureMutation();
  const router = useRouter();
  return (
    <Frame title={block.prompt} action={own && <Button variant="outline" size="sm" onClick={() => router.push(`/app/studio?draw=${encodeURIComponent(block.prompt)}`)}><FileText />Go on in the studio</Button>}>
      <div className="grid grid-cols-2 gap-2">
        {block.recipes.map((r: Recipe, i) => (
          <motion.div key={r.seed + r.form} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.09, duration: 0.45 }} className="group relative overflow-hidden rounded-xl">
            <Picture recipe={r} size={560} />
            <span className="absolute right-2 bottom-2 flex gap-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              {own && <Button variant="outline" size="icon-sm" title="Keep in the library" onClick={() => act(keep({ recipe: r }), "Kept in your library")}><FolderPlus /><span className="sr-only">Keep picture {i + 1} in the library</span></Button>}
              <Button variant="outline" size="icon-sm" title="Save as PNG" onClick={() => savePicture(r)}><Download /><span className="sr-only">Save picture {i + 1} as PNG</span></Button>
            </span>
          </motion.div>
        ))}
      </div>
    </Frame>
  );
}

/** What an answer shows beside its words. Without a chat it can only be read. */
export function BlockView({ block, chatId }: { block: Block; chatId?: string }) {
  if (block.type === "chart") return <ChartCard block={block} />;
  if (block.type === "table") return <TableCard block={block} />;
  if (block.type === "draft") return <DraftCard block={block} chatId={chatId} />;
  return <PictureCard block={block} own={!!chatId} />;
}
