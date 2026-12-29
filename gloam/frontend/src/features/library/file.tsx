"use client";

import { Download, FolderKanban, Loader2, MessageSquare, PenLine, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Failed, Loading, Pager, Row } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, FormDialog, otherError, PickField, TextField } from "@/components/shared/form";
import { Picture, savePicture } from "@/components/three/picture";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { FileDetail } from "@/gen/views";
import { act } from "@/lib/act";
import { bytes, plural } from "@/lib/format";
import { date } from "@/lib/time";
import { useStoreState, NEW } from "@/store";
import { api } from "@/store/api";
import { useAsk } from "@/store/ask";
import { StarButton } from "./files";

function SheetTable({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const { data, error, refetch, isFetching } = api.useSheetQuery({ id, page });
  if (!data) return error ? <Failed error={error} retry={refetch} home={false} /> : <Loading rows={1} height="h-64" />;
  return (
    <>
      <div className={cn("quiet-scroll max-h-[46dvh] overflow-auto rounded-xl border bg-sheet transition-opacity", isFetching && "opacity-60")} tabIndex={0}>
        <table className="w-full text-[0.8125rem]">
          <caption className="sr-only">Rows of this file</caption>
          <thead className="sticky top-0 bg-popover text-left shadow-[0_1px_0_var(--line)]"><tr>{data.columns.map((c) => <th key={c.name} scope="col" className={cn("px-3 py-2 font-medium whitespace-nowrap", c.type === "number" && "text-right")}>{c.name}<span className="block text-xs font-normal text-soft">{c.type === "number" ? (c.unit === "money" ? "money" : c.unit === "percent" ? "percent" : "number") : c.type}</span></th>)}</tr></thead>
          <tbody>{data.rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className={cn("px-3 py-1.5 whitespace-nowrap", data.columns[j]?.type === "number" && "figure text-right")}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <Pager page={data.page} pages={data.pages} onChange={setPage} />
    </>
  );
}

function Preview({ file }: { file: FileDetail }) {
  if (file.recipe) return <Picture recipe={file.recipe} size={1000} className="rounded-2xl" />;
  // eslint-disable-next-line @next/next/no-img-element -- a private file, the image server must not keep a copy
  if (file.kind === "IMAGE") return <img src={`/api/files/${file.id}/raw`} alt={file.name} className="w-full rounded-2xl" />;
  if (file.kind === "SHEET") return <SheetTable id={file.id} />;
  if (file.text) return <pre tabIndex={0} className={cn("quiet-scroll max-h-[52dvh] overflow-auto rounded-xl border bg-sheet p-4 text-[0.8125rem] leading-relaxed", file.kind === "CODE" ? "font-mono" : "font-sans whitespace-pre-wrap")}>{file.text}</pre>;
  return <p className="rounded-xl bg-well px-4 py-6 text-center text-soft">The text of this file can’t be read, so answers can’t use it. You can still save it.</p>;
}

function Content({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: file, error, refetch } = api.useFileQuery(id);
  const [wish, setWish] = useState<"name" | "project" | "drop">();
  const [change, changing] = api.useChangeFileMutation();
  const [drop, { isLoading: dropping }] = api.useDropFilesMutation();
  const { data: projects = [] } = api.useProjectsQuery();
  const [text, setText] = useState("");
  const { start } = useAsk();
  const busy = useStoreState((s) => !!s.ui.live[NEW]);
  const router = useRouter();
  if (!file) return <div className="p-5 pt-14">{error ? <Failed error={error} retry={refetch} home={false} /> : <Loading rows={2} />}</div>;
  const ideas = file.kind === "SHEET" ? ["What is in this table?", "Show it by month as a chart"] : file.readable ? ["Sum it up in three sentences"] : [];
  const save = async (x: { name?: string; projectId?: string | null }) => {
    if ("data" in (await change({ id, ...x }))) setWish(undefined);
  };
  return (
    <div className="quiet-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
      <header className="flex items-start gap-2 p-5 pr-14">
        <div className="min-w-0 flex-1"><SheetTitle className="text-lg leading-snug font-semibold break-words">{file.name}</SheetTitle><SheetDescription className="mt-0.5 text-sm text-soft">{file.note}</SheetDescription></div>
        <StarButton file={file} />
      </header>
      <div className="grid gap-5 px-5 pb-6">
        <Preview key={id} file={file} />
        {file.readable && (
          <form onSubmit={(e) => (e.preventDefault(), text.trim() && void start({ text, fileIds: [id], library: false }))} className="rounded-2xl bg-well/70 p-2">
            <div className="flex gap-2"><input aria-label="Ask about this file" placeholder="Ask about this file" value={text} onChange={(e) => setText(e.target.value)} className="h-9 min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none placeholder:text-soft" /><Button type="submit" disabled={busy || !text.trim()}>{busy ? <Loader2 className="animate-spin" /> : <MessageSquare />}Ask</Button></div>
            <div className="mt-1 flex flex-wrap gap-1">{ideas.map((i) => <button key={i} type="button" onClick={() => setText(i)} className="ring-focus rounded-full px-2.5 py-1 text-xs text-soft hover:bg-well hover:text-ink">{i}</button>)}</div>
          </form>
        )}
        <div className="flex flex-wrap gap-2">
          {file.recipe ? <Button variant="outline" onClick={() => savePicture(file.recipe!, file.name.replace(/\.png$/, ""))}><Download />Save PNG</Button> : <Button variant="outline" nativeButton={false} render={<a href={`/api/files/${id}/raw`} download={file.name} />}><Download />Save</Button>}
          {file.recipe && <Button variant="outline" onClick={() => router.push(`/app/studio?draw=${encodeURIComponent(file.recipe!.prompt)}`)}><Sparkles />Draw more like this</Button>}
          <Button variant="outline" onClick={() => (setText(file.name), changing.reset(), setWish("name"))}><PenLine />Rename</Button>
          <Button variant="outline" onClick={() => (changing.reset(), setWish("project"))}><FolderKanban />Project</Button>
          <Button variant="destructive" onClick={() => setWish("drop")}><Trash2 />Delete</Button>
        </div>
        <dl>
          <Row label="Project">{file.project ? <Link href={`/app/projects/${file.project.id}`} className="underline underline-offset-4">{file.project.name}</Link> : "None"}</Row>
          <Row label="Added by">{file.owner}, {date(file.createdAt)}</Row>
          {!file.recipe && <Row label="Size">{bytes(file.size)}</Row>}
          <Row label="Used in">{file.usedIn.length ? <span className="grid justify-items-end gap-1">{file.usedIn.map((c) => <Link key={c.id} href={`/app/chats/${c.id}`} className="underline underline-offset-4">{c.title}</Link>)}</span> : "No chat of yours yet"}</Row>
        </dl>
      </div>
      <FormDialog open={wish === "name"} onClose={() => setWish(undefined)} title="Rename the file" submit="Save" busy={changing.isLoading} error={otherError(changing.error, ["name"])} onSubmit={() => save({ name: text })}><TextField label="Name" value={text} onChange={(e) => setText(e.target.value)} autoFocus error={errorOf(changing.error, "name")} /></FormDialog>
      {wish === "project" && <ProjectWish now={file.project?.id ?? ""} projects={projects} busy={changing.isLoading} error={otherError(changing.error, [])} onClose={() => setWish(undefined)} onSave={(p) => save({ projectId: p || null })} />}
      <Confirm open={wish === "drop"} onClose={() => setWish(undefined)} title="Delete this file?" action="Delete" busy={dropping} onConfirm={async () => {
        if (await act(drop([id]), "File deleted")) onClose();
      }}>“{file.name}” is gone for everyone in the workspace. {file.usedIn.length ? `It was used in ${plural(file.usedIn.length, "chat")} of yours, and those answers stay.` : ""}</Confirm>
    </div>
  );
}
export function ProjectWish({ now, projects, busy, error, onClose, onSave }: { now: string; projects: { id: string; name: string }[]; busy: boolean; error?: string; onClose: () => void; onSave: (id: string) => void }) {
  const [id, setId] = useState(now);
  return <FormDialog open onClose={onClose} title="Put in a project" submit="Save" busy={busy} error={error} onSubmit={() => onSave(id)}><PickField label="Project" value={id} onChange={setId} options={[{ value: "", label: "No project" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]} /></FormDialog>;
}

/** One file, from the side. Its address can be shared. */
export function FileSheet({ id, onClose }: { id: string; onClose: () => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-xl! lg:rounded-l-3xl">{id && <Content key={id} id={id} onClose={onClose} />}</SheetContent>
    </Sheet>
  );
}
