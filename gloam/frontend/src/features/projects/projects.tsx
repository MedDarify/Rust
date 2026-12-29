"use client";

import { FilePlus, FolderPlus, MessageSquare, PenLine, Trash2, Upload } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Empty, Failed, Load, Loading, PageHead, Panel } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { AreaField, errorOf, FormDialog, otherError, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import type { ProjectLine, ProjectView } from "@/gen/views";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useParam } from "@/lib/hooks";
import { hueOf } from "@/lib/names";
import { ago } from "@/lib/time";
import { NEW, useStoreState } from "@/store";
import { api } from "@/store/api";
import { stopAnswer, useAsk } from "@/store/ask";
import { Composer } from "../chat/composer";
import { DocCard, NewDoc } from "../docs/list";
import { FileMark, LibraryTabs, UploadDialog } from "../library/files";
import { FileSheet } from "../library/file";

const HUES = [28, 70, 118, 158, 200, 232, 285, 340];

function ProjectForm({ start, open, onClose, onSaved }: { start?: ProjectView; open: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const [add, adding] = api.useAddProjectMutation();
  const [change, changing] = api.useChangeProjectMutation();
  const [v, setV] = useState({ name: start?.name ?? "", about: start?.about ?? "", hue: start?.hue ?? HUES[0] });
  const error = start ? changing.error : adding.error;
  return (
    <FormDialog open={open} onClose={onClose} title={start ? "Change the project" : "New project"} note={start ? undefined : "A project keeps chats, files and documents about one thing together."} submit={start ? "Save" : "Create"} busy={adding.isLoading || changing.isLoading} error={otherError(error, ["name", "about"])} onSubmit={async () => {
      if (start) {
        if ("data" in (await change({ id: start.id, ...v }))) onSaved(start.id);
      } else {
        const r = await add(v);
        if (r.data) onSaved(r.data.id);
      }
    }}>
      <TextField label="Name" autoFocus value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={errorOf(error, "name")} />
      <TextField label="What it is about" value={v.about} onChange={(e) => setV({ ...v, about: e.target.value })} error={errorOf(error, "about")} />
      <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">{HUES.map((h) => <button key={h} type="button" role="radio" aria-checked={v.hue === h} aria-label={`Colour ${h}`} onClick={() => setV({ ...v, hue: h })} style={{ background: hueOf(h) }} className={cn("ring-focus size-8 rounded-full outline-2 outline-offset-2", v.hue === h ? "outline-ink" : "outline-transparent")} />)}</div>
    </FormDialog>
  );
}

/** A folder that opens a little under the pointer. */
function Folder({ p, i }: { p: ProjectLine; i: number }) {
  const color = hueOf(p.hue);
  return (
    <motion.li initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 260, damping: 26 }}>
      <motion.div initial="rest" whileHover="open" animate="rest" className="relative pt-7" style={{ perspective: 900 }}>
        <span aria-hidden className="absolute top-3 left-0 h-16 w-28 rounded-t-2xl" style={{ background: `color-mix(in oklab, ${color} 62%, #fff)` }} />
        <span aria-hidden className="absolute inset-x-0 top-7 h-20 rounded-t-2xl rounded-l-none" style={{ background: `color-mix(in oklab, ${color} 62%, #fff)` }} />
        <motion.span aria-hidden variants={{ rest: { y: 14 }, open: { y: 0 } }} className="absolute inset-x-6 top-5 h-20 rounded-xl bg-white shadow-md" />
        <motion.div variants={{ rest: { rotateX: 0 }, open: { rotateX: -14 } }} transition={{ type: "spring", stiffness: 300, damping: 22 }} style={{ transformOrigin: "50% 100%", background: `linear-gradient(165deg, color-mix(in oklab, ${color} 88%, #fff), ${color})` }} className="relative mt-6 rounded-2xl text-[#fff] shadow-[var(--glass-shade)]">
          <Link href={`/app/projects/${p.id}`} className="ring-focus flex h-40 flex-col rounded-2xl bg-black/18 p-4">
            <span className="text-lg leading-snug font-medium">{p.name}</span>
            <span className="mt-1 line-clamp-2 text-[0.8125rem] text-white/95">{p.about}</span>
            <span className="mt-auto text-xs text-white/95">{plural(p.chats, "chat")}, {plural(p.files, "file")}, {plural(p.docs, "document")}</span>
          </Link>
        </motion.div>
      </motion.div>
    </motion.li>
  );
}

export function Projects() {
  const q = api.useProjectsQuery();
  const [doing, setDoing] = useParam("do", "");
  const router = useRouter();
  return (
    <>
      <PageHead title="Library" note="Projects keep chats, files and documents about one thing together, with instructions for the answers." />
      <LibraryTabs at="projects" />
      <div className="mb-2 flex justify-end"><Button variant="outline" onClick={() => setDoing("new")}><FolderPlus />New project</Button></div>
      <Load q={q}>{(list) => list.length ? <ul className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">{list.map((p, i) => <Folder key={p.id} p={p} i={i} />)}</ul> : <Empty title="No projects yet" className="glass border-solid" action={<Button onClick={() => setDoing("new")}><FolderPlus />New project</Button>}>Start one for the next thing you work on.</Empty>}</Load>
      <ProjectForm key={doing} open={doing === "new"} onClose={() => setDoing("")} onSaved={(id) => router.push(`/app/projects/${id}`)} />
    </>
  );
}

function Instructions({ project }: { project: ProjectView }) {
  const [change, { isLoading, error }] = api.useChangeProjectMutation();
  const [text, setText] = useState(project.instructions);
  const open = text !== project.instructions;
  return (
    <Panel title="Instructions" note="Every answer in this project follows them.">
      <AreaField label="What answers should keep in mind" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} className="[&>label]:sr-only" placeholder="Use the brand voice. Give dates as day and month." error={errorOf(error, "instructions")} />
      {open && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-3 flex gap-1.5"><Button size="sm" disabled={isLoading} onClick={() => act(change({ id: project.id, instructions: text }), "Instructions saved")}>Save</Button><Button size="sm" variant="ghost" onClick={() => setText(project.instructions)}>Undo</Button></motion.div>}
    </Panel>
  );
}

export function Project({ id }: { id: string }) {
  const { data: p, error, refetch } = api.useProjectQuery(id);
  const [wish, setWish] = useState<"edit" | "drop" | "upload" | "doc">();
  const [file, setFile] = useParam("file", "");
  const [drop, { isLoading: dropping }] = api.useDropProjectMutation();
  const router = useRouter();
  const { start } = useAsk();
  const busy = useStoreState((s) => !!s.ui.live[NEW]);
  const [text, setText] = useState("");
  if (!p) return <div className="lg:pt-14">{error ? <Failed error={error} retry={refetch} /> : <Loading rows={3} />}</div>;
  const close = () => setWish(undefined);
  return (
    <>
      <PageHead back={{ href: "/app/projects", name: "Projects" }} title={<span className="flex items-center gap-3"><span aria-hidden className="size-4 shrink-0 rounded-[5px]" style={{ background: hueOf(p.hue) }} />{p.name}</span>} note={p.about} action={<><Button variant="ghost" className="glass-strong" onClick={() => setWish("edit")}><PenLine />Change</Button><Button variant="ghost" size="icon" className="glass-strong" onClick={() => setWish("drop")}><Trash2 /><span className="sr-only">Delete the project</span></Button></>} />
      <Composer className="mb-4" text={text} onText={setText} busy={busy} onStop={() => stopAnswer(NEW)} onSend={(q) => start({ ...q, projectId: id })} placeholder={`Ask something about ${p.name}`} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-4">
          <Panel title="Your chats">
            {p.chatList.length ? <ul className="-mx-2">{p.chatList.map((c) => <li key={c.id}><Link href={`/app/chats/${c.id}`} className="ring-focus flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-panel"><MessageSquare className="size-4 shrink-0 text-soft" aria-hidden /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.title}</span><span className="block truncate text-xs text-soft">{c.last.replaceAll("**", "")}</span></span><span className="shrink-0 text-xs text-soft">{ago(c.updatedAt)}</span></Link></li>)}</ul> : <p className="text-sm text-soft">Ask the first question above. Chats are private until you share one.</p>}
          </Panel>
          <section>
            <div className="mt-2 mb-3 flex items-center justify-between"><h2 className="font-medium">Documents</h2><Button variant="outline" size="sm" onClick={() => setWish("doc")}><FilePlus />New</Button></div>
            {p.docList.length ? <ul className="grid gap-3 sm:grid-cols-2">{p.docList.map((d, i) => <DocCard key={d.id} doc={{ ...d, project: null }} i={i} />)}</ul> : <Empty title="No documents yet" />}
          </section>
        </div>
        <div className="grid content-start gap-4">
          <Instructions key={p.instructions} project={p} />
          <Panel title="Files" action={<Button variant="outline" size="sm" onClick={() => setWish("upload")}><Upload />Add</Button>}>
            {p.fileList.length ? <ul className="-mx-2">{p.fileList.map((f) => <li key={f.id}><button type="button" onClick={() => setFile(f.id)} className="ring-focus flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-panel"><FileMark file={f} /><span className="min-w-0"><span className="block truncate text-sm font-medium">{f.name}</span><span className="block truncate text-xs text-soft">{f.note}</span></span></button></li>)}</ul> : <p className="text-sm text-soft">Files here are read first when you ask in this project.</p>}
          </Panel>
        </div>
      </div>
      {wish === "edit" && <ProjectForm start={p} open onClose={close} onSaved={close} />}
      <UploadDialog open={wish === "upload"} onClose={close} projectId={id} />
      <NewDoc open={wish === "doc"} onClose={close} projectId={id} />
      <FileSheet id={file} onClose={() => setFile("")} />
      <Confirm open={wish === "drop"} onClose={close} title="Delete this project?" action="Delete" busy={dropping} onConfirm={async () => {
        if (await act(drop(id), "Project deleted")) router.replace("/app/projects");
      }}>Its chats, files and documents stay, but they are no longer kept together.</Confirm>
    </>
  );
}
