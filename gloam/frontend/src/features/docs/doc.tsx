"use client";

import { ArrowUp, Check, CloudOff, Download, Ellipsis, FolderKanban, History, Loader2, MessageSquare, Printer, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Choices, Failed, Loading } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { otherError } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { DocBlock, DocView, Suggestion } from "@/gen/views";
import { act } from "@/lib/act";
import { makeBlock, wordsIn } from "@/lib/blocks";
import { plural } from "@/lib/format";
import { messageOf, statusOf } from "@/lib/problem";
import { ago } from "@/lib/time";
import { api } from "@/store/api";
import { DocText } from "../chat/blocks";
import { ProjectWish } from "../library/file";
import { type Change, Editor } from "./editor";

const WISHES = ["Make it shorter", "Make it clearer", "Fix the spelling", "Add a summary"];
type Saving = "saved" | "open" | "saving" | "lost" | "conflict";

/** Saves a moment after the last key, one save at a time, always on top of the version it started from. */
function useSaving(doc: DocView, title: string, blocks: DocBlock[]) {
  const [save] = api.useSaveDocMutation();
  const [state, setState] = useState<Saving>("saved");
  const version = useRef(doc.version);
  const kept = useRef({ title: doc.title, blocks: doc.blocks });
  const now = useRef({ title, blocks });
  const busy = useRef(false);
  const send = useCallback(async () => {
    const open = () => (now.current.title !== kept.current.title || now.current.blocks !== kept.current.blocks) && !!now.current.title.trim();
    if (busy.current || !open()) return;
    busy.current = true;
    setState("saving");
    try {
      // Someone who types on while it saves gets another round.
      while (open()) {
        const next = now.current;
        version.current = (await save({ id: doc.id, version: version.current, title: next.title, blocks: next.blocks }).unwrap()).version;
        kept.current = next;
      }
      setState("saved");
    } catch (e) {
      setState(statusOf(e) === 409 ? "conflict" : "lost");
    }
    busy.current = false;
  }, [doc.id, save]);
  useEffect(() => {
    now.current = { title, blocks };
    if (title === kept.current.title && blocks === kept.current.blocks) return;
    setState((s) => (s === "conflict" ? s : "open"));
    const t = setTimeout(() => void send(), 900);
    return () => clearTimeout(t);
  }, [title, blocks, send]);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (now.current.blocks !== kept.current.blocks || now.current.title !== kept.current.title) e.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      void send(); // going to another page of the app
    };
  }, [send]);
  return { state, retry: send };
}

const SAYS: Record<Saving, React.ReactNode> = {
  saved: <><Check className="size-3.5" />Saved</>,
  open: <>Not saved yet</>,
  saving: <><Loader2 className="size-3.5 animate-spin" />Saving</>,
  lost: <><CloudOff className="size-3.5" />Not saved</>,
  conflict: <><TriangleAlert className="size-3.5" />Changed elsewhere</>,
};

function Helper({ doc, blocks, picked, offer, onOffer, onTakeAll }: { doc: DocView; blocks: DocBlock[]; picked: string | null; offer: Suggestion | null; onOffer: (s: Suggestion | null) => void; onTakeAll: () => void }) {
  const [suggest, { isLoading }] = api.useSuggestMutation();
  const [wish, setWish] = useState("");
  const [only, setOnly] = useState<"all" | "one">("all");
  const ask = async (text: string) => {
    if (!text.trim()) return;
    try {
      onOffer(await suggest({ id: doc.id, wish: text, ids: only === "one" && picked ? [picked] : [] }).unwrap());
      setWish("");
    } catch (e) {
      toast.error(messageOf(e));
    }
  };
  const open = offer ? offer.changes.length + (offer.added.length ? 1 : 0) : 0;
  return (
    <div className="grid gap-4">
      <p className="text-[0.8125rem] text-soft">Say what to change. You see every change first, and take only the ones you like.</p>
      <Choices label="What to change" value={only} onChange={setOnly} options={[{ value: "all", label: "All of it" }, { value: "one", label: "Only this part" }]} />
      {only === "one" && <p className="line-clamp-2 rounded-xl bg-well px-3 py-2 text-[0.8125rem] text-soft">{blocks.find((b) => b.id === picked)?.text || "Click into the part you mean."}</p>}
      <div className="flex flex-wrap gap-1.5">{WISHES.map((w) => <button key={w} type="button" disabled={isLoading} onClick={() => ask(w)} className="ring-focus h-8 rounded-full border bg-sheet/60 px-3 text-[0.8125rem] hover:bg-sheet disabled:opacity-50">{w}</button>)}</div>
      <form onSubmit={(e) => (e.preventDefault(), void ask(wish))} className="flex items-center gap-1.5 rounded-full border bg-sheet/70 p-1">
        <input aria-label="Another change" placeholder="Or write it" value={wish} maxLength={500} onChange={(e) => setWish(e.target.value)} className="h-8 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-soft" />
        <Button type="submit" size="icon-sm" disabled={isLoading || !wish.trim()}>{isLoading ? <Loader2 className="animate-spin" /> : <ArrowUp />}<span className="sr-only">Ask</span></Button>
      </form>
      <AnimatePresence mode="wait">
        {isLoading ? <motion.p key="wait" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-sm text-soft"><Sparkles className="size-4 animate-pulse" />Reading your text</motion.p> : offer && (
          <motion.div key="offer" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl border bg-sheet/70 p-4 text-sm">
            <p>{offer.note}</p>
            {open > 0 && <div className="mt-3 flex flex-wrap items-center gap-1.5"><Button size="sm" onClick={onTakeAll}>{open > 1 ? `Take all ${open}` : "Take it"}</Button><Button size="sm" variant="ghost" onClick={() => onOffer(null)}>Leave all</Button></div>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Versions({ doc, onBack }: { doc: DocView; onBack: () => void }) {
  const q = api.useVersionsQuery(doc.id);
  const [restore, { isLoading }] = api.useRestoreMutation();
  if (!q.data) return q.error ? <Failed error={q.error} retry={q.refetch} home={false} /> : <Loading rows={3} height="h-14" />;
  return (
    <ol className="grid gap-1">
      {q.data.map((v, i) => (
        <li key={v.version} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-panel">
          <span className="figure grid size-8 shrink-0 place-items-center rounded-full bg-well text-xs">{v.version}</span>
          <span className="min-w-0 flex-1 text-sm"><span className="block truncate font-medium">{v.note || v.title}</span><span className="block text-xs text-soft">{v.by}, {ago(v.at)}</span></span>
          {i > 0 && <Button variant="ghost" size="sm" disabled={isLoading} onClick={async () => (await act(restore({ id: doc.id, version: v.version }), "This version is back")) && onBack()}>Bring back</Button>}
        </li>
      ))}
    </ol>
  );
}

function Page({ doc, reload }: { doc: DocView; reload: () => void }) {
  const [title, setTitle] = useState(doc.title);
  const [blocks, setBlocks] = useState(doc.blocks.length ? doc.blocks : [makeBlock("text")]);
  const [offer, setOffer] = useState<Suggestion | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [side, setSide] = useState<"help" | "old">("help");
  const [wish, setWish] = useState<"drop" | "project">();
  const { state, retry } = useSaving(doc, title, blocks);
  const [drop, { isLoading: dropping }] = api.useDropDocMutation();
  const [save, moving] = api.useSaveDocMutation();
  const { data: projects = [] } = api.useProjectsQuery();
  const router = useRouter();
  const fits = offer?.changes.filter((c) => blocks.some((b) => b.id === c.id && b.text === c.before)) ?? [];
  const take = (list: Change[], added: DocBlock[] = []) => setBlocks([...blocks.map((b) => ({ ...b, text: list.find((c) => c.id === b.id)?.after ?? b.text })), ...added]);
  const done = (left: Suggestion) => setOffer(left.changes.length || left.added.length ? left : null);
  const todo = blocks.filter((b) => b.type === "todo");
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <article className="glass-strong min-w-0 rounded-3xl p-5 sm:p-10 sm:pl-14 lg:mt-14 print:border-0 print:shadow-none">
        <input aria-label="Name of the document" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="mb-6 w-full border-b bg-transparent pb-3 text-sm text-soft outline-none focus:border-ring" />
        <Editor blocks={blocks} onChange={setBlocks} changes={fits} picked={side === "help" ? picked : null} onPick={setPicked} onDecide={(c, yes) => {
          if (yes) take([c]);
          if (offer) done({ ...offer, changes: offer.changes.filter((x) => x !== c) });
        }} />
        <AnimatePresence>
          {!!offer?.added.length && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl border border-dashed border-good bg-good-soft/50 p-4">
              <DocText blocks={offer.added} />
              <div className="mt-3 flex gap-1.5"><Button size="sm" onClick={() => (take([], offer.added), done({ ...offer, added: [] }))}><Check />Add this</Button><Button size="sm" variant="ghost" onClick={() => done({ ...offer, added: [] })}>Leave it</Button></div>
            </motion.div>
          )}
        </AnimatePresence>
      </article>
      <aside data-no-print className="glass self-start rounded-3xl p-4 lg:sticky lg:top-20 lg:mt-14">
        <div className="mb-4 flex items-center gap-2 text-[0.8125rem] text-soft">
          <span role="status" className="flex items-center gap-1.5">{SAYS[state]}</span>
          {state === "lost" && <Button size="xs" variant="outline" onClick={retry}>Try again</Button>}
          <span className="ml-auto figure">{plural(wordsIn(blocks), "word")}{todo.length > 0 && `, ${todo.filter((t) => t.done).length} of ${todo.length} done`}</span>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}><Ellipsis /><span className="sr-only">More for this document</span></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-xl p-1">
              {doc.chatId && <DropdownMenuItem render={<Link href={`/app/chats/${doc.chatId}`} />}><MessageSquare />The chat it came from</DropdownMenuItem>}
              <DropdownMenuItem render={<a href={`/api/documents/${doc.id}/export`} download />}><Download />Save as Markdown</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setTimeout(() => window.print(), 150)}><Printer />Print or save as PDF</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setWish("project")}><FolderKanban />Put in a project</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => setWish("drop")}><Trash2 />Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {state === "conflict" && <div role="alert" className="mb-4 rounded-2xl bg-warn-soft p-3.5 text-sm text-warn-ink"><p>Someone else saved this document while you were writing. Copy what you need, then load their version.</p><Button size="sm" variant="outline" className="mt-2.5 text-ink" onClick={reload}>Load the new version</Button></div>}
        <Choices className="mb-4" label="Beside the text" value={side} onChange={setSide} options={[{ value: "help", label: <><Sparkles className="size-3.5" />Help</> }, { value: "old", label: <><History className="size-3.5" />Versions</> }]} />
        {side === "help" ? <Helper doc={doc} blocks={blocks} picked={picked} offer={offer} onOffer={setOffer} onTakeAll={() => (take(fits, offer?.added), setOffer(null))} /> : <Versions doc={doc} onBack={reload} />}
      </aside>
      <Confirm open={wish === "drop"} onClose={() => setWish(undefined)} title="Delete this document?" action="Delete" busy={dropping} onConfirm={async () => {
        if (await act(drop(doc.id), "Document deleted")) router.replace("/app/documents");
      }}>“{title}” and its old versions are gone for everyone.</Confirm>
      {wish === "project" && <ProjectWish now={doc.project?.id ?? ""} projects={projects} busy={moving.isLoading} error={otherError(moving.error, [])} onClose={() => setWish(undefined)} onSave={async (p) => {
        if (state !== "saved") return void toast("Wait a moment, the text is still being saved.");
        if ("data" in (await save({ id: doc.id, version: doc.version, projectId: p || null }))) {
            setWish(undefined);
            reload();
          }
      }} />}
    </div>
  );
}

export function Document({ id }: { id: string }) {
  const { data, error, refetch, isFetching } = api.useDocQuery(id, { refetchOnMountOrArgChange: true });
  const [round, setRound] = useState(0);
  if (error) return <div className="lg:pt-16"><Failed error={error} retry={refetch} /></div>;
  // An old copy from the last visit must not be edited, so the page waits for the fresh one.
  if (!data || (isFetching && !round)) return <Loading rows={2} height="h-[40dvh]" className="lg:pt-14" />;
  return (
    <>
      <h1 className="sr-only">{data.title}</h1>
      <Page key={`${id}|${round}`} doc={data} reload={async () => {
        await refetch();
        setRound((r) => r + 1);
      }} />
    </>
  );
}
