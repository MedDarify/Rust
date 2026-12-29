"use client";

import { FilePlus, Loader2, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Empty, Load, Meter, PageHead, SearchField } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import type { DocBlockType, DocLine } from "@/gen/views";
import { makeBlock } from "@/lib/blocks";
import { useParam, useSearchText } from "@/lib/hooks";
import { messageOf } from "@/lib/problem";
import { ago } from "@/lib/time";
import { NEW, useStoreState } from "@/store";
import { api } from "@/store/api";
import { useAsk } from "@/store/ask";
import { LibraryTabs } from "../library/files";

const START: { name: string; about: string; lines: [DocBlockType, string][] }[] = [
  { name: "Empty page", about: "Just start", lines: [["text", ""]] },
  { name: "Meeting", about: "Who, what, and what next", lines: [["title", "Meeting"], ["heading", "Who was there"], ["bullet", ""], ["heading", "What we decided"], ["bullet", ""], ["heading", "To do"], ["todo", ""]] },
  { name: "Plan", about: "Goal, steps, risks", lines: [["title", "Plan"], ["note", "The goal in one sentence"], ["heading", "Steps"], ["todo", ""], ["todo", ""], ["heading", "What can go wrong"], ["bullet", ""]] },
];

export function DocCard({ doc, i = 0 }: { doc: DocLine; i?: number }) {
  return (
    <motion.li initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} whileHover={{ y: -3 }}>
      <Link href={`/app/documents/${doc.id}`} className="glass ring-focus flex h-44 flex-col rounded-2xl p-4">
        <span className="line-clamp-2 leading-snug font-medium">{doc.title}</span>
        <span className="mt-1.5 line-clamp-3 text-[0.8125rem] leading-snug text-soft">{doc.about}</span>
        <span className="mt-auto grid gap-2 text-xs text-soft">
          {doc.todo.all > 0 && <span className="flex items-center gap-2"><Meter label="Things done" value={doc.todo.done} of={doc.todo.all} className="flex-1" /><span className="figure">{doc.todo.done} of {doc.todo.all}</span></span>}
          <span className="truncate">{doc.owner}, {ago(doc.updatedAt)}{doc.project ? `, in ${doc.project.name}` : ""}</span>
        </span>
      </Link>
    </motion.li>
  );
}

export function NewDoc({ open, onClose, projectId }: { open: boolean; onClose: () => void; projectId?: string }) {
  const [add, { isLoading, error }] = api.useAddDocMutation();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState(0);
  const router = useRouter();
  return (
    <FormDialog open={open} onClose={onClose} title="New document" submit="Create" busy={isLoading} error={otherError(error, ["title"])} onSubmit={async () => {
      const r = await add({ title: title.trim() || START[kind].name, projectId, blocks: START[kind].lines.map(([t, text]) => makeBlock(t, t === "title" && title.trim() ? title.trim() : text)) });
      if (r.data) router.push(`/app/documents/${r.data.id}`);
    }}>
      <TextField label="Name" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={START[kind].name} autoFocus error={errorOf(error, "title")} />
      <div role="group" aria-label="Start with" className="grid grid-cols-3 gap-2">
        {START.map((s, i) => <button key={s.name} type="button" aria-pressed={i === kind} onClick={() => setKind(i)} className="ring-focus rounded-xl border p-3 text-left transition-colors aria-pressed:border-brand aria-pressed:bg-tint"><span className="block text-sm font-medium">{s.name}</span><span className="block text-xs text-soft">{s.about}</span></button>)}
      </div>
    </FormDialog>
  );
}

export function Documents() {
  const { typed, setTyped, calm } = useSearchText();
  const [doing, setDoing] = useParam("do", "");
  const q = api.useDocsQuery({ q: calm });
  const [wish, setWish] = useState("");
  const { start } = useAsk();
  const busy = useStoreState((s) => !!s.ui.live[NEW]);
  return (
    <>
      <PageHead title="Library" note="Documents everyone here can read and change." />
      <LibraryTabs at="documents" />
      <form onSubmit={(e) => {
        e.preventDefault();
        if (wish.trim()) start({ text: /^(write|draft|plan|make)\b/i.test(wish.trim()) ? wish : `Write ${wish}`, library: true }).catch((x) => toast.error(messageOf(x)));
      }} className="glass-strong mb-6 flex items-center gap-2 rounded-full p-1.5 pl-2">
        <Sparkles className="ml-3 size-4 shrink-0 text-soft" aria-hidden />
        <input aria-label="Have a first version written" placeholder="Have it written: a plan for the spring fair" value={wish} onChange={(e) => setWish(e.target.value)} className="h-9 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-soft" />
        <Button type="submit" disabled={busy || !wish.trim()}>{busy && <Loader2 className="animate-spin" />}Write it</Button>
      </form>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><SearchField label="Find a document" value={typed} onChange={setTyped} className="w-full sm:w-72" /><Button variant="outline" onClick={() => setDoing("new")}><FilePlus />New document</Button></div>
      <Load q={q}>{(docs) => docs.length ? <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{docs.map((d, i) => <DocCard key={d.id} doc={d} i={i} />)}</ul> : <Empty title={calm ? "No document has these words" : "No documents yet"} className="glass border-solid">Write one yourself, or have a first version written.</Empty>}</Load>
      <NewDoc open={doing === "new"} onClose={() => setDoing("")} />
    </>
  );
}
