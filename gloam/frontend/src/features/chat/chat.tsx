"use client";

import { ArrowDown, Copy, Download, Ellipsis, FolderKanban, Link2 } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Failed, Loading } from "@/components/shared/bits";
import { LogoMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import type { ChatView } from "@/gen/views";
import { act } from "@/lib/act";
import { firstName } from "@/lib/format";
import { useMe } from "@/lib/hooks";
import { NEW, useStoreState } from "@/store";
import { api } from "@/store/api";
import { stopAnswer, useAsk } from "@/store/ask";
import { Answer, LiveAnswer, Question } from "./answer";
import { Composer } from "./composer";
import { ChatListButton, ChatMenu } from "./list";

function ShareButton({ chat }: { chat: ChatView }) {
  const [share, { isLoading }] = api.useShareChatMutation();
  const link = chat.shareToken ? `${window.location.origin}/shared/${chat.shareToken}` : "";
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" className="glass-strong max-sm:w-9 max-sm:px-0" />}><Link2 /><span className="max-sm:sr-only">Share</span></PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl p-4">
        <div className="flex items-start justify-between gap-4">
          <div><PopoverTitle className="font-medium">Share by link</PopoverTitle><PopoverDescription className="mt-1 text-[0.8125rem] text-soft">Whoever has the link can read this chat, also without an account. They can’t open your files.</PopoverDescription></div>
          <Switch aria-label="Share by link" checked={chat.shared} disabled={isLoading} onCheckedChange={(on) => act(share({ id: chat.id, on }), on ? undefined : "The link no longer works")} />
        </div>
        {link && (
          <div className="mt-1 flex gap-2">
            <Input readOnly aria-label="Link to this chat" value={link} onFocus={(e) => e.target.select()} className="h-9" />
            <Button size="icon" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Link copied"), () => toast.error("The browser did not allow copying."))}><Copy /><span className="sr-only">Copy the link</span></Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Keeps the newest line in sight while the answer grows, until the person scrolls up. */
function useFollow(sign: unknown) {
  const box = useRef<HTMLDivElement>(null);
  const [low, setLow] = useState(true);
  const near = useRef(true);
  const onScroll = useCallback(() => {
    const el = box.current!;
    near.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    setLow(near.current);
  }, []);
  const down = useCallback((smooth = true) => box.current?.scrollTo({ top: box.current.scrollHeight, behavior: smooth ? "smooth" : "instant" }), []);
  useEffect(() => {
    if (near.current) down(false);
  }, [sign, down]);
  return { box, low, onScroll, down, stick: () => (near.current = true) };
}

export function ChatPage({ id }: { id: string }) {
  const { data: chat, error, refetch } = api.useChatQuery(id);
  const live = useStoreState((s) => s.ui.live[id]);
  const { ask, again } = useAsk();
  const router = useRouter();
  const [text, setText] = useState("");
  const { box, low, onScroll, down, stick } = useFollow(`${chat?.messages.length}|${live?.text.length}|${live?.steps.length}|${live?.blocks.length}`);

  if (error) return <div className="flex-1 lg:pt-16"><Failed error={error} retry={refetch} /></div>;
  const messages = chat?.messages ?? [];
  const lastId = messages.at(-1)?.role === "assistant" ? messages.at(-1)!.id : null;
  const send = (q: Parameters<typeof ask>[1]) => {
    stick();
    void ask(id, q);
  };
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 lg:pr-72 xl:pr-80">
        <ChatListButton />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-medium">{chat?.title ?? " "}</h1>
          {chat?.project && <Link href={`/app/projects/${chat.project.id}`} className="ring-focus flex w-fit max-w-full items-center gap-1 rounded-sm text-xs text-soft hover:text-ink"><FolderKanban className="size-3 shrink-0" aria-hidden /><span className="truncate">{chat.project.name}</span></Link>}
        </div>
        {chat && (
          <>
            <Button variant="ghost" size="icon" title="Save as a text file" className="glass-strong max-sm:hidden" nativeButton={false} render={<a href={`/api/chats/${id}/export`} download />}><Download /><span className="sr-only">Save as a text file</span></Button>
            <ShareButton chat={chat} />
            <ChatMenu chat={chat} onDropped={() => router.replace("/app/chats")} trigger={<Button variant="ghost" size="icon" className="glass-strong"><Ellipsis /><span className="sr-only">More for this chat</span></Button>} />
          </>
        )}
      </header>
      <section aria-label="Chat" className="glass relative mt-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl">
        <div ref={box} onScroll={onScroll} tabIndex={0} className="quiet-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none">
          <div className="mx-auto grid w-full max-w-3xl gap-7 px-4 pt-6 pb-8 sm:px-6">
            {!chat && <Loading rows={3} />}
            {messages.map((m) => (m.role === "user" ? <Question key={m.id} text={m.text} files={m.files} /> : <Answer key={m.id} message={m} chatId={id} last={m.id === lastId && !live} onNext={(t) => send({ text: t, model: chat?.model })} onAgain={() => (stick(), void again(id, { model: chat?.model, library: true }, messages.findLast((x) => x.role === "user")?.text ?? ""))} />))}
            {live && <LiveAnswer live={live} />}
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-3xl px-2.5 pb-2.5 sm:px-4 sm:pb-4">
          {!low && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="absolute -top-12 left-1/2 -translate-x-1/2"><Button variant="outline" size="icon" onClick={() => down()}><ArrowDown /><span className="sr-only">Go to the newest answer</span></Button></motion.div>}
          <Composer text={text} onText={setText} onSend={send} onStop={() => stopAnswer(id)} busy={!!live} model={chat?.model} autoFocus placeholder="Ask something else" />
        </div>
      </section>
    </div>
  );
}

/** Real questions for the files that are there. They only fill the box, so they can be changed first. */
export function useIdeas() {
  const { data } = api.useFilesQuery({});
  const uses = useMe()?.prefs.uses ?? [];
  const names = new Set(data?.files.map((f) => f.name));
  const table = data?.files.find((f) => f.kind === "SHEET");
  const all: [use: string, idea: string][] = names.has("sales-by-region.csv")
    ? [["numbers", "Which regions missed their target this month?"], ["numbers", "Show revenue by month as a chart"], ["files", "What does our returns policy say about broken glass?"], ["mail", "Which letters need an answer?"], ["pictures", "Draw a warm lamp behind fog as a picture"], ["writing", "Write a plan for the launch of Halo 2"]]
    : [["files", table ? `What is in ${table.name}?` : "What can you do?"], ["writing", "Write a plan for the launch of a new product"], ["pictures", "Draw orange poppies in the morning as a picture"], ["numbers", "What is 18% of 2,450?"]];
  // What the person said on the first day comes first.
  return all.sort((a, b) => Number(uses.includes(b[0])) - Number(uses.includes(a[0]))).map(([, idea]) => idea);
}

export function NewChat() {
  const me = useMe();
  const { start } = useAsk();
  const busy = useStoreState((s) => !!s.ui.live[NEW]);
  const [text, setText] = useState("");
  const ideas = useIdeas();
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2"><ChatListButton /><h1 className="font-medium">New chat</h1></header>
      <section className="glass mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto rounded-3xl p-3 sm:p-6">
        <div className="m-auto grid w-full max-w-2xl gap-6 py-6">
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 220, damping: 18 }} className="mx-auto"><LogoMark className="size-14" /></motion.div>
          <p className="display text-center text-[1.75rem]">What do you want to know, {me ? firstName(me.user.name) : ""}?</p>
          <Composer big text={text} onText={setText} onSend={start} onStop={() => stopAnswer(NEW)} busy={busy} autoFocus />
          <div className="flex flex-wrap justify-center gap-1.5">{ideas.slice(0, 4).map((i) => <button key={i} type="button" onClick={() => setText(i)} className="ring-focus rounded-2xl border bg-sheet/50 px-3.5 py-1.5 text-[0.8125rem] transition-colors hover:bg-sheet">{i}</button>)}</div>
        </div>
      </section>
    </div>
  );
}
