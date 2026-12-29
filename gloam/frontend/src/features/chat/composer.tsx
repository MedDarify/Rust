"use client";

import { ArrowUp, Brain, Check, ChevronDown, FileUp, LibraryBig, Loader2, Mic, Plus, Square, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { KindMark } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { FileRef, ModelView } from "@/gen/views";
import { useCalm, useMe } from "@/lib/hooks";
import { FILE_KINDS } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { useCanListen, useListen } from "@/lib/speech";
import { api } from "@/store/api";
import type { Question } from "@/store/ask";

export const LOCAL = "gloam-local";
/** The models, and the one that will answer: this chat's, then the person's own choice, then the best that works. */
export function useModels(wish?: string) {
  const { data } = api.useModelsQuery();
  const me = useMe();
  const models = data?.models ?? [];
  const ready = (id?: string) => models.find((m) => m.id === id && m.ready);
  const current = ready(wish) ?? ready(me?.prefs.model) ?? (data?.key ? models.find((m) => m.id !== LOCAL) : models[0]);
  return { models, current, key: !!data?.key, nameOf: (id: string) => models.find((m) => m.id === id)?.name ?? id };
}

export function ModelPicker({ models, current, hasKey, onPick, className }: { models: ModelView[]; current?: ModelView; hasKey: boolean; onPick: (id: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn("ring-focus inline-flex h-9 max-w-44 items-center gap-1 rounded-full px-3 text-[0.8125rem] text-soft transition-colors hover:bg-well hover:text-ink", className)}>
        <span className="sr-only">Who answers: </span><span className="truncate">{current?.name ?? "Model"}</span><ChevronDown className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" side="top" sideOffset={10} className="w-80 gap-0 rounded-2xl p-1.5">
        <PopoverTitle className="px-3 pt-2 pb-1.5 text-sm font-medium">Who answers</PopoverTitle>
        {models.map((m) => (
          <button key={m.id} type="button" disabled={!m.ready} aria-pressed={m.id === current?.id} onClick={() => (onPick(m.id), setOpen(false))} className="ring-focus flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left hover:bg-well disabled:opacity-50 disabled:hover:bg-transparent">
            <span className="min-w-0 flex-1"><span className="block font-medium">{m.name}</span><span className="block text-[0.8125rem] text-soft">{m.about}</span><span className="block text-xs text-soft">{m.price}</span></span>
            {m.id === current?.id && <Check className="mt-0.5 size-4 shrink-0" aria-hidden />}
          </button>
        ))}
        {!hasKey && <p className="mx-1.5 mt-1 mb-1.5 rounded-xl bg-well px-3 py-2 text-xs text-soft">The Claude models work once the server has an API key. It goes in the file .env as ANTHROPIC_API_KEY.</p>}
      </PopoverContent>
    </Popover>
  );
}

/** Finds files in the library and gives back the ones to use. */
function FilePicker({ picked, onPick, onUpload, busy }: { picked: FileRef[]; onPick: (f: FileRef) => void; onUpload: (files: File[]) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim());
  const { data } = api.useFilesQuery({ q: calm }, { skip: !open });
  const input = useRef<HTMLInputElement>(null);
  const files = data?.files.filter((f) => f.readable).slice(0, 6) ?? [];
  return (
    <>
      <input ref={input} type="file" multiple hidden onChange={(e) => (onUpload([...(e.target.files ?? [])]), (e.target.value = ""))} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="ring-focus grid size-9 place-items-center rounded-full border text-ink transition-colors hover:bg-well" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className={cn("size-4 transition-transform", open && "rotate-45")} aria-hidden />}<span className="sr-only">Add files</span>
        </PopoverTrigger>
        <PopoverContent align="start" side="top" sideOffset={10} className="w-80 gap-1 rounded-2xl p-1.5">
          <PopoverTitle className="sr-only">Add files</PopoverTitle>
          <button type="button" onClick={() => (input.current?.click(), setOpen(false))} className="ring-focus flex h-11 items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-well"><FileUp className="size-4 text-soft" aria-hidden />From this computer</button>
          <div className="px-1.5"><Input aria-label="Find in the library" placeholder="Find in the library" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 rounded-full bg-transparent px-3.5" /></div>
          <ul>
            {files.map((f) => {
              const on = picked.some((p) => p.id === f.id);
              return (
                <li key={f.id}>
                  <button type="button" disabled={on} onClick={() => (onPick({ id: f.id, name: f.name, note: f.note }), setOpen(false))} className="ring-focus flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-well disabled:opacity-50">
                    <KindMark icon={FILE_KINDS[f.kind].icon} color={FILE_KINDS[f.kind].color} className="size-8" />
                    <span className="min-w-0"><span className="block truncate text-[0.8125rem] font-medium">{f.name}</span><span className="block truncate text-xs text-soft">{f.note}</span></span>
                  </button>
                </li>
              );
            })}
            {data && !files.length && <li className="px-3 py-3 text-sm text-soft">No file that can be read has this name.</li>}
          </ul>
        </PopoverContent>
      </Popover>
    </>
  );
}

function Toggle({ on, onChange, icon: Icon, children, title }: { on: boolean; onChange: (v: boolean) => void; icon: typeof Brain; children: string; title: string }) {
  return (
    <button type="button" aria-pressed={on} title={title} onClick={() => onChange(!on)} className={cn("ring-focus inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[0.8125rem] transition-colors", on ? "border-transparent bg-tint font-medium text-brand-ink" : "text-soft hover:bg-well hover:text-ink")}>
      <Icon className="size-4" aria-hidden /><span className="max-sm:sr-only">{children}</span>
    </button>
  );
}

/** Where questions are written. `text` and `onText` belong to the page, so a chip can fill it. */
export function Composer({ text, onText, onSend, onStop, busy, model: chatModel, placeholder = "Ask about your files, or say what to make", autoFocus, big, className }: { text: string; onText: (t: string) => void; onSend: (q: Question) => void; onStop?: () => void; busy: boolean; model?: string; placeholder?: string; autoFocus?: boolean; big?: boolean; className?: string }) {
  const [files, setFiles] = useState<FileRef[]>([]);
  const [picked, setPicked] = useState<string>();
  const [think, setThink] = useState(false);
  const [library, setLibrary] = useState(true);
  const [over, setOver] = useState(false);
  const [upload, { isLoading: uploading }] = api.useUploadMutation();
  const { models, current, key } = useModels(picked ?? chatModel);
  const area = useRef<HTMLTextAreaElement>(null);
  const canListen = useCanListen();
  const { on: listening, words, start, stop } = useListen({ keepOn: true, onDone: (t) => onText(`${text}${text && !/\s$/.test(text) ? " " : ""}${t}`), onProblem: (m) => toast.error(m) });
  const claude = !!current && current.id !== LOCAL;

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 260)}px`;
  }, [text, words]);
  useEffect(() => {
    if (autoFocus && matchMedia("(pointer: fine)").matches) area.current?.focus();
  }, [autoFocus]);

  const add = async (list: File[]) => {
    if (!list.length) return;
    try {
      const done = await upload({ files: list }).unwrap();
      setFiles((f) => [...f, ...done.map((d) => ({ id: d.id, name: d.name, note: d.note }))].slice(0, 10));
      const blind = done.filter((d) => !d.readable);
      if (blind.length) toast(`${blind[0].name} is in your library, but its text can’t be read.`);
    } catch (e) {
      toast.error(messageOf(e));
    }
  };
  const send = () => {
    const t = text.trim();
    if (!t || busy || uploading) return;
    stop();
    onSend({ text: t, fileIds: files.map((f) => f.id), model: current?.id, think: think && claude, library });
    onText("");
    setFiles([]);
  };
  return (
    <form
      data-no-print
      onSubmit={(e) => (e.preventDefault(), send())}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void add([...e.dataTransfer.files]);
      }}
      className={cn("glass-strong relative rounded-3xl p-2.5 transition-shadow focus-within:shadow-[var(--glass-shade),0_0_0_3px_color-mix(in_oklab,var(--ring)_22%,transparent)]", className)}
    >
      <AnimatePresence initial={false}>
        {files.length > 0 && (
          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="flex flex-wrap gap-1.5 overflow-hidden px-1 pt-1">
            {files.map((f) => (
              <motion.li key={f.id} layout initial={{ scale: 0.85 }} animate={{ scale: 1 }} className="flex h-8 max-w-60 items-center gap-1.5 rounded-full bg-well pr-1 pl-3 text-[0.8125rem]">
                <span className="truncate">{f.name}</span>
                <button type="button" onClick={() => setFiles(files.filter((x) => x !== f))} className="ring-focus grid size-6 shrink-0 place-items-center rounded-full hover:bg-well"><X className="size-3.5" aria-hidden /><span className="sr-only">Remove {f.name}</span></button>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      <textarea
        ref={area}
        rows={big ? 2 : 1}
        value={listening && words ? `${text}${text ? " " : ""}${words}` : text}
        readOnly={listening && !!words}
        onChange={(e) => onText(e.target.value)}
        onPaste={(e) => {
          const list = [...e.clipboardData.files];
          if (list.length) {
            e.preventDefault();
            void add(list);
          }
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          send();
        }}
        aria-label="Your question"
        placeholder={listening ? "I am listening" : placeholder}
        maxLength={20_000}
        className="quiet-scroll block w-full resize-none bg-transparent px-3 pt-2.5 pb-3 text-[0.9375rem] leading-6 outline-none placeholder:text-soft max-sm:text-base"
      />
      <div className="flex items-center gap-1.5">
        <FilePicker picked={files} busy={uploading} onPick={(f) => setFiles([...files, f].slice(0, 10))} onUpload={add} />
        <Toggle on={library} onChange={setLibrary} icon={LibraryBig} title="Look for the answer in all files of the library">Library</Toggle>
        {claude && <Toggle on={think} onChange={setThink} icon={Brain} title="Takes longer, for harder questions">Think longer</Toggle>}
        <span className="ml-auto" />
        <ModelPicker models={models} current={current} hasKey={key} onPick={setPicked} />
        {canListen && (
          <button type="button" aria-pressed={listening} onClick={listening ? stop : start} className={cn("ring-focus relative grid size-9 shrink-0 place-items-center rounded-full transition-colors", listening ? "bg-bad-soft text-bad-ink" : "text-soft hover:bg-well hover:text-ink")}>
            {listening && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-bad-soft" />}
            <Mic className="relative size-[1.125rem]" aria-hidden /><span className="sr-only">{listening ? "Stop listening" : "Say it instead"}</span>
          </button>
        )}
        {busy && onStop ? (
          <Button type="button" size="icon" onClick={onStop}><Square className="size-3.5! fill-current" /><span className="sr-only">Stop the answer</span></Button>
        ) : (
          <Button type="submit" size="icon" disabled={!text.trim() || busy || uploading}>{busy ? <Loader2 className="animate-spin" /> : <ArrowUp className="size-[1.125rem]!" />}<span className="sr-only">Send</span></Button>
        )}
      </div>
      {over && <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-3xl border-2 border-dashed border-ring bg-[var(--glass-strong)] font-medium">Drop the files here</div>}
    </form>
  );
}
