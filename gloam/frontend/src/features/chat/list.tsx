"use client";

import { Ellipsis, FolderKanban, Link2, PanelLeft, PenLine, Pin, PinOff, SquarePen, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Failed, Loading, Meter, SearchField } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, FormDialog, otherError, PickField, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { ChatLine } from "@/gen/views";
import { act } from "@/lib/act";
import { count } from "@/lib/format";
import { useCalm, useMe } from "@/lib/hooks";
import { addDays, dayOf, shortDate, today } from "@/lib/time";
import { useStoreState } from "@/store";
import { api } from "@/store/api";

type Wish = "name" | "project" | "drop";
/** Everything one can do with a chat, in a small menu. Also used at the top of the chat itself. */
export function ChatMenu({ chat, trigger, onDropped }: { chat: Pick<ChatLine, "id" | "title" | "pinned" | "project">; trigger: React.ReactElement; onDropped?: () => void }) {
  const [wish, setWish] = useState<Wish>();
  const [change, changing] = api.useChangeChatMutation();
  const [drop, { isLoading: dropping }] = api.useDropChatMutation();
  const { data: projects = [] } = api.useProjectsQuery(undefined, { skip: wish !== "project" });
  const [title, setTitle] = useState("");
  const [project, setProject] = useState("");
  const close = () => setWish(undefined);
  const save = async (x: { title?: string; projectId?: string | null }) => {
    if ("data" in (await change({ id: chat.id, ...x }))) close();
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={trigger} />
        <DropdownMenuContent align="end" className="w-48 rounded-xl p-1">
          <DropdownMenuItem onClick={() => act(change({ id: chat.id, pinned: !chat.pinned }))}>{chat.pinned ? <PinOff /> : <Pin />}{chat.pinned ? "Unpin" : "Pin to the top"}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => (setTitle(chat.title), changing.reset(), setWish("name"))}><PenLine />Rename</DropdownMenuItem>
          <DropdownMenuItem onClick={() => (setProject(chat.project?.id ?? ""), changing.reset(), setWish("project"))}><FolderKanban />Put in a project</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setWish("drop")}><Trash2 />Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <FormDialog open={wish === "name"} onClose={close} title="Rename the chat" submit="Save" busy={changing.isLoading} error={otherError(changing.error, ["title"])} onSubmit={() => save({ title })}>
        <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoFocus error={errorOf(changing.error, "title")} />
      </FormDialog>
      <FormDialog open={wish === "project"} onClose={close} title="Put in a project" note="Answers then follow the project’s instructions, and look in its files first." submit="Save" busy={changing.isLoading} error={otherError(changing.error, [])} onSubmit={() => save({ projectId: project || null })}>
        <PickField label="Project" value={project} onChange={setProject} options={[{ value: "", label: "No project" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]} />
      </FormDialog>
      <Confirm open={wish === "drop"} onClose={close} title="Delete this chat?" action="Delete" busy={dropping} onConfirm={async () => {
        if (!(await act(drop(chat.id), "Chat deleted"))) return;
        close();
        onDropped?.();
      }}>“{chat.title}” and its answers will be gone. Files and documents stay.</Confirm>
    </>
  );
}

function groups(chats: ChatLine[]) {
  const now = today();
  const names: [string, (c: ChatLine) => boolean][] = [
    ["Pinned", (c) => c.pinned],
    ["Today", (c) => dayOf(c.updatedAt) >= now],
    ["Yesterday", (c) => dayOf(c.updatedAt) === addDays(now, -1)],
    ["Previous 7 days", (c) => dayOf(c.updatedAt) >= addDays(now, -7)],
    ["Older", () => true],
  ];
  const out = names.map(([name]) => ({ name, chats: [] as ChatLine[] }));
  for (const c of chats) out[names.findIndex(([, fits]) => fits(c))].chats.push(c);
  return out.filter((g) => g.chats.length);
}

export function ChatList({ onPick }: { onPick?: () => void }) {
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim());
  const { data, error, refetch } = api.useChatsQuery({ q: calm });
  const live = useStoreState((s) => s.ui.live);
  const path = usePathname();
  const router = useRouter();
  const me = useMe();
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex items-center gap-2">
        <SearchField label="Find in your chats" value={q} onChange={setQ} className="flex-1" />
        <Button size="icon" nativeButton={false} render={<Link href="/app/chats" onClick={onPick} />}><SquarePen /><span className="sr-only">New chat</span></Button>
      </div>
      <nav aria-label="Your chats" className="quiet-scroll -mx-1.5 min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
        {!data ? error ? <Failed error={error} retry={refetch} /> : <Loading rows={6} height="h-9" /> : !data.length ? <p className="px-2 py-6 text-center text-sm text-soft">{calm ? "No chat has these words." : "Your chats will be listed here."}</p> : groups(data).map((g) => (
          <section key={g.name} className="mb-4">
            <h2 className="px-3 pb-1 text-xs text-soft">{g.name}</h2>
            <ul>
              <AnimatePresence initial={false}>
                {g.chats.map((c) => {
                  const on = path === `/app/chats/${c.id}`;
                  return (
                    <motion.li key={c.id} layout="position" exit={{ opacity: 0, height: 0 }} transition={{ type: "spring", stiffness: 420, damping: 36 }} className={cn("group relative flex items-center rounded-xl transition-colors", on ? "bg-well" : "hover:bg-panel")}>
                      <Link href={`/app/chats/${c.id}`} aria-current={on ? "page" : undefined} onClick={onPick} className={cn("ring-focus flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl px-3 text-sm", on && "font-medium")}>
                        {live[c.id] && <span className="size-2 shrink-0 animate-pulse rounded-full bg-[#ff7f4d]"><span className="sr-only">Answer is being written</span></span>}
                        <span className="truncate">{c.title}</span>
                        {c.shared && <Link2 className="ml-auto size-3.5 shrink-0 text-soft group-focus-within:invisible group-hover:invisible" aria-label="Shared by link" />}
                      </Link>
                      <ChatMenu chat={c} onDropped={() => on && router.replace("/app/chats")} trigger={<button type="button" className="ring-focus absolute right-1 grid size-7 place-items-center rounded-full text-soft opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-well hover:text-ink aria-expanded:opacity-100 pointer-coarse:opacity-100"><Ellipsis className="size-4" /><span className="sr-only">More for “{c.title}”</span></button>} />
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </section>
        ))}
      </nav>
      {me && (
        <Link href="/app/usage" className="ring-focus block rounded-2xl bg-well/70 px-3.5 py-3 text-xs text-soft hover:text-ink">
          <span className="mb-2 flex justify-between gap-2"><span>Credits this month</span><span className="figure">{count(me.credits.used)} of {count(me.credits.limit)}</span></span>
          <Meter label="Credits used" value={me.credits.used} of={me.credits.limit} />
          <span className="mt-2 block">New ones on {shortDate(me.credits.resetsAt)}</span>
        </Link>
      )}
    </div>
  );
}

/** The same list on a phone, behind a button. */
export function ChatListButton() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="glass-strong lg:hidden" />}><PanelLeft /><span className="sr-only">Your chats</span></SheetTrigger>
      <SheetContent side="left" className="w-[88%] p-4 pt-3"><SheetTitle className="pt-1">Your chats</SheetTitle><ChatList onPick={() => setOpen(false)} /></SheetContent>
    </Sheet>
  );
}
