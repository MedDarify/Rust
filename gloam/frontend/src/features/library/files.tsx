"use client";

import { FileUp, FolderKanban, LayoutGrid, List, Loader2, Plus, Star, Trash2, Upload, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Choices, Empty, Filter, KindMark, Load, Meter, PageHead, Pager, SearchField } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { Picture } from "@/components/three/picture";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { FileKind, FileView } from "@/gen/views";
import { act } from "@/lib/act";
import { bytes, plural } from "@/lib/format";
import { useParam, useSearchText } from "@/lib/hooks";
import { FILE_KINDS, hueOf } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { ago } from "@/lib/time";
import { api } from "@/store/api";
import { FileSheet } from "./file";

const KINDS = Object.keys(FILE_KINDS) as FileKind[];

/** What a file looks like: the picture itself, or the mark of its kind. */
export function FileMark({ file, className }: { file: FileView; className?: string }) {
  if (file.recipe) return <span className={cn("block size-9 shrink-0 overflow-hidden rounded-lg", className)}><Picture recipe={file.recipe} size={96} fill /></span>;
  // eslint-disable-next-line @next/next/no-img-element -- a private file, the image server must not keep a copy
  if (file.kind === "IMAGE") return <img src={`/api/files/${file.id}/raw`} alt="" loading="lazy" className={cn("size-9 shrink-0 rounded-lg object-cover", className)} />;
  return <KindMark icon={FILE_KINDS[file.kind].icon} color={FILE_KINDS[file.kind].color} className={className} />;
}
export function StarButton({ file, className }: { file: FileView; className?: string }) {
  const [change] = api.useChangeFileMutation();
  return <button type="button" aria-pressed={file.starred} aria-label={`Star ${file.name}`} onClick={() => act(change({ id: file.id, starred: !file.starred }))} className={cn("ring-focus grid size-8 place-items-center rounded-full text-soft hover:bg-well", className)}><motion.span key={String(file.starred)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}><Star className={cn("size-4", file.starred && "fill-[#e5a11f] text-[#e5a11f]")} /></motion.span></button>;
}

export function useAddFiles(projectId?: string) {
  const [upload, { isLoading }] = api.useUploadMutation();
  const add = async (files: File[]) => {
    if (!files.length) return false;
    try {
      const done = await upload({ files, projectId }).unwrap();
      toast.success(`${plural(done.length, "file")} added`);
      return true;
    } catch (e) {
      toast.error(messageOf(e));
      return false;
    }
  };
  return { add, adding: isLoading };
}
export function UploadDialog({ open, onClose, projectId }: { open: boolean; onClose: () => void; projectId?: string }) {
  const { add, adding } = useAddFiles(projectId);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const take = async (list: FileList | null) => {
    if (await add([...(list ?? [])])) onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-3xl p-5 sm:max-w-md">
        <DialogHeader><DialogTitle className="text-lg font-semibold">Add files</DialogTitle><DialogDescription>Everyone in the workspace can use them. At most 10 at once, up to 10 MB each.</DialogDescription></DialogHeader>
        <input ref={input} type="file" multiple hidden onChange={(e) => (void take(e.target.files), (e.target.value = ""))} />
        <button
          type="button"
          disabled={adding}
          onClick={() => input.current?.click()}
          onDragOver={(e) => (e.preventDefault(), setOver(true))}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => (e.preventDefault(), setOver(false), void take(e.dataTransfer.files))}
          className={cn("ring-focus grid h-48 place-items-center rounded-2xl border-2 border-dashed transition-colors", over ? "border-ring bg-well" : "border-input hover:bg-panel")}
        >
          <span className="grid justify-items-center gap-2 text-center">
            <motion.span animate={{ y: over ? -6 : 0 }}>{adding ? <Loader2 className="size-7 animate-spin text-soft" /> : <FileUp className="size-7 text-soft" strokeWidth={1.6} />}</motion.span>
            <span className="font-medium">{adding ? "Adding" : "Drop files here, or press to choose"}</span>
            <span className="text-[0.8125rem] text-soft">Tables as CSV, texts, code and pictures can be read</span>
          </span>
        </button>
      </DialogContent>
    </Dialog>
  );
}

function Table({ files, picked, onPick, onOpen }: { files: FileView[]; picked: string[]; onPick: (ids: string[]) => void; onOpen: (id: string) => void }) {
  const all = files.every((f) => picked.includes(f.id));
  return (
    <table className="w-full table-fixed text-sm">
      <caption className="sr-only">Files</caption>
      <thead className="text-left text-xs text-soft">
        <tr>
          <th className="w-9 pb-2 pl-1"><Checkbox aria-label="Pick all files of this page" checked={all} onCheckedChange={(on) => onPick(on ? files.map((f) => f.id) : [])} /></th>
          <th className="pb-2 font-medium">Name</th><th className="w-40 pb-2 font-medium max-lg:hidden">Project</th><th className="w-32 pb-2 font-medium max-xl:hidden">Added by</th><th className="w-24 pb-2 text-right font-medium max-md:hidden">Size</th><th className="w-28 pb-2 text-right font-medium max-md:hidden">Changed</th><th className="w-10 pb-2"><span className="sr-only">Star</span></th>
        </tr>
      </thead>
      <tbody>
        <AnimatePresence initial={false}>
          {files.map((f) => (
            <motion.tr key={f.id} layout="position" exit={{ opacity: 0, x: -20 }} className={cn("group relative border-t transition-colors", picked.includes(f.id) ? "bg-well" : "hover:bg-panel")}>
              <td className="pl-1"><Checkbox aria-label={`Pick ${f.name}`} checked={picked.includes(f.id)} onCheckedChange={(on) => onPick(on ? [...picked, f.id] : picked.filter((x) => x !== f.id))} /></td>
              <td className="py-2 pr-3"><button type="button" onClick={() => onOpen(f.id)} className="ring-focus flex w-full min-w-0 items-center gap-3 rounded-lg text-left"><FileMark file={f} /><span className="min-w-0"><span className="block truncate font-medium">{f.name}</span><span className="block truncate text-xs text-soft">{f.note}</span></span></button></td>
              <td className="truncate pr-3 text-soft max-lg:hidden">{f.project?.name}</td>
              <td className="truncate pr-3 text-soft max-xl:hidden">{f.owner}</td>
              <td className="figure text-right text-soft max-md:hidden">{f.recipe ? "Recipe" : bytes(f.size)}</td>
              <td className="text-right text-soft max-md:hidden">{ago(f.updatedAt)}</td>
              <td className="text-right"><StarButton file={f} className={cn(!f.starred && "sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100")} /></td>
            </motion.tr>
          ))}
        </AnimatePresence>
      </tbody>
    </table>
  );
}
function Tiles({ files, onOpen }: { files: FileView[]; onOpen: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {files.map((f, i) => (
        <motion.li key={f.id} layout initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.025 }}>
          <button type="button" onClick={() => onOpen(f.id)} className="ring-focus group block w-full overflow-hidden rounded-2xl border bg-sheet/60 text-left">
            <span className="grid aspect-[4/3] place-items-center overflow-hidden bg-well/50 transition-transform duration-500 group-hover:scale-[1.04]">{f.kind === "IMAGE" ? <FileMark file={f} className="size-full rounded-none" /> : <FileMark file={f} className="size-14 rounded-2xl [&_svg]:size-6!" />}</span>
            <span className="block border-t bg-sheet/70 px-3 py-2.5"><span className="block truncate text-[0.8125rem] font-medium">{f.name}</span><span className="block truncate text-xs text-soft">{f.note}</span></span>
          </button>
        </motion.li>
      ))}
    </ul>
  );
}

/** Tabs of the three kinds of things that live in the library. */
export function LibraryTabs({ at }: { at: "files" | "documents" | "projects" }) {
  return (
    <nav aria-label="Library" className="mb-5 flex gap-5 border-b">
      {([["files", "Files", "/app/library"], ["documents", "Documents", "/app/documents"], ["projects", "Projects", "/app/projects"]] as const).map(([key, name, href]) => (
        <Link key={key} href={href} aria-current={at === key ? "page" : undefined} className={cn("ring-focus relative rounded-sm pb-2.5 text-[0.9375rem]", at === key ? "font-medium" : "text-soft hover:text-ink")}>{name}{at === key && <motion.span layoutId="library-tab" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-ink" />}</Link>
      ))}
    </nav>
  );
}

export function Library() {
  const { typed, setTyped, calm } = useSearchText();
  const [kind, setKind] = useParam<FileKind | "" | "STAR">("kind", "", ["", "STAR", ...KINDS]);
  const [projectId, setProject] = useParam("project", "");
  const [sort, setSort] = useParam<"new" | "name" | "size">("sort", "new", ["new", "name", "size"]);
  const [view, setView] = useParam<"list" | "tiles">("view", "list", ["list", "tiles"]);
  const [open, setOpen] = useParam("file", "");
  const [doing, setDoing] = useParam("do", "");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [drop, { isLoading: dropping }] = api.useDropFilesMutation();
  const { data: projects = [] } = api.useProjectsQuery();
  const [over, setOver] = useState(false);
  const { add, adding } = useAddFiles(projectId || undefined);
  const q = api.useFilesQuery({ q: calm, kind: kind === "STAR" ? "" : kind, starred: kind === "STAR", projectId, sort, page });
  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
    setPicked([]);
  };
  const counts = q.data?.counts;
  const total = counts ? KINDS.reduce((n, k) => n + counts[k], 0) : undefined;
  return (
    <div
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && !doing && (e.preventDefault(), setOver(true))}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => !doing && (e.preventDefault(), setOver(false), void add([...e.dataTransfer.files]))}
    >
      <PageHead title="Library" note="Files everyone here can use. Answers look in them first." />
      <LibraryTabs at="files" />
      <ul className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {projects.slice(0, 3).map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={projectId === p.id} onClick={() => change(setProject)(projectId === p.id ? "" : p.id)} className={cn("glass ring-focus flex h-20 w-full items-center gap-3 rounded-2xl px-4 text-left transition-transform hover:-translate-y-0.5", projectId === p.id && "outline-2 outline-brand")}>
              <KindMark icon={FolderKanban} color={hueOf(p.hue)} /><span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block text-xs text-soft">{plural(p.files, "file")}</span></span>
            </button>
          </li>
        ))}
        <li className="glass flex h-20 flex-col justify-center rounded-2xl px-4">{q.data ? <><span className="mb-2 flex justify-between text-xs text-soft"><span>Room</span><span className="figure">{bytes(q.data.used)} of {bytes(q.data.limit)}</span></span><Meter label="Room used" value={q.data.used} of={q.data.limit} /></> : <span className="text-xs text-soft">Room</span>}</li>
      </ul>
      <section className="glass rounded-2xl p-3 sm:p-4">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Choices label="Kind" value={kind} onChange={change(setKind)} options={[{ value: "", label: "All", count: total }, ...KINDS.filter((k) => counts?.[k] || kind === k).map((k) => ({ value: k, label: FILE_KINDS[k].name, count: counts?.[k] })), { value: "STAR", label: "Starred" }]} />
          <SearchField label="Find by name or content" value={typed} onChange={(v) => (setTyped(v), setPage(1))} className="min-w-44 flex-1 sm:max-w-72" />
          <span className="ml-auto flex items-center gap-2">
            <Filter label="Order" value={sort} onChange={(v) => setSort(v as typeof sort)} options={[{ value: "new", label: "Newest first" }, { value: "name", label: "By name" }, { value: "size", label: "Largest first" }]} />
            <Button variant="ghost" size="icon" title={view === "list" ? "Show as tiles" : "Show as a list"} onClick={() => setView(view === "list" ? "tiles" : "list")}>{view === "list" ? <LayoutGrid /> : <List />}<span className="sr-only">{view === "list" ? "Show as tiles" : "Show as a list"}</span></Button>
            <Button onClick={() => setDoing("upload")} disabled={adding}>{adding ? <Loader2 className="animate-spin" /> : <Upload />}Add files</Button>
          </span>
        </div>
        <Load q={q} rows={4}>
          {(d) => d.files.length ? (
            <>
              {view === "tiles" ? <Tiles files={d.files} onOpen={setOpen} /> : <Table files={d.files} picked={picked} onPick={setPicked} onOpen={setOpen} />}
              <Pager page={d.page} pages={d.pages} onChange={(p) => (setPage(p), setPicked([]))} />
            </>
          ) : <Empty title={calm || kind || projectId ? "No file fits" : "The library is empty"} action={<Button variant="outline" onClick={() => setDoing("upload")}><Plus />Add files</Button>}>{calm || kind || projectId ? "Try another word, or show all kinds." : "Add a table or a text, and ask about it in a chat."}</Empty>}
        </Load>
      </section>
      <AnimatePresence>
        {picked.length > 0 && (
          <motion.div initial={{ y: 60, opacity: 0, x: "-50%" }} animate={{ y: 0, opacity: 1, x: "-50%" }} exit={{ y: 60, opacity: 0, x: "-50%" }} transition={{ type: "spring", stiffness: 400, damping: 32 }} className="fixed bottom-24 left-1/2 z-30 flex items-center gap-1 rounded-full bg-[#17181f] p-1.5 pl-5 text-sm text-white shadow-2xl lg:bottom-7 dark:bg-[#33343f]">
            <span className="figure mr-3 whitespace-nowrap">{plural(picked.length, "file")} picked</span>
            <Button variant="ghost" size="sm" className="text-white hover:bg-white/15 hover:text-white" onClick={() => setAsking(true)}><Trash2 />Delete</Button>
            <Button variant="ghost" size="icon-sm" className="text-white hover:bg-white/15 hover:text-white" onClick={() => setPicked([])}><X /><span className="sr-only">Pick nothing</span></Button>
          </motion.div>
        )}
      </AnimatePresence>
      <Confirm open={asking} onClose={() => setAsking(false)} title={`Delete ${plural(picked.length, "file")}?`} action="Delete" busy={dropping} onConfirm={async () => {
        if (!(await act(drop(picked), `${plural(picked.length, "file")} deleted`))) return;
        setAsking(false);
        setPicked([]);
      }}>They are gone for everyone in the workspace. Answers that used them stay.</Confirm>
      <UploadDialog open={doing === "upload"} onClose={() => setDoing("")} projectId={projectId || undefined} />
      <FileSheet id={open} onClose={() => setOpen("")} />
      {over && <div className="pointer-events-none fixed inset-3 z-40 grid place-items-center rounded-3xl border-2 border-dashed border-ring bg-[var(--glass-strong)] text-lg font-medium">Drop to add to the library</div>}
    </div>
  );
}
