"use client";

import { AudioLines, BellRing, FileText, Image as ImageIcon, MessageSquare, Table2, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Empty, KindMark, Loading } from "@/components/shared/bits";
import { Picture } from "@/components/three/picture";
import type { ChatLine, DocLine, FileView, RunLine } from "@/gen/views";
import { firstName, plural } from "@/lib/format";
import { useMe, useNow } from "@/lib/hooks";
import { AGENTS, RUNS } from "@/lib/names";
import { bare } from "@/lib/rich";
import { ago, greeting, hourOf } from "@/lib/time";
import { NEW, useStoreState } from "@/store";
import { api } from "@/store/api";
import { stopAnswer, useAsk } from "@/store/ask";
import { useIdeas } from "./chat/chat";
import { Composer } from "./chat/composer";

type Item = { key: string; at: string; href: string; title: string; note: string; kind: string; icon: LucideIcon; color: string; picture?: FileView["recipe"] };

/** The newest things of every kind, mixed, so the last work is one press away. */
function recent(chats: ChatLine[], docs: DocLine[], files: FileView[], runs: RunLine[]): Item[] {
  const sheet = files.find((f) => f.kind === "SHEET");
  const pictures = files.filter((f) => f.recipe).slice(0, 2);
  return [
    ...chats.slice(0, 3).map((c) => ({ key: c.id, at: c.updatedAt, href: `/app/chats/${c.id}`, title: c.title, note: bare(c.last), kind: "Chat", icon: MessageSquare, color: "#4c5fd5" })),
    ...docs.slice(0, 1).map((d) => ({ key: d.id, at: d.updatedAt, href: `/app/documents/${d.id}`, title: d.title, note: d.todo.all ? `${d.todo.done} of ${d.todo.all} things done` : d.about, kind: "Document", icon: FileText, color: "#0a9a86" })),
    ...pictures.map((f) => ({ key: f.id, at: f.updatedAt, href: `/app/library?file=${f.id}`, title: f.recipe!.prompt, note: "", kind: "Picture", icon: ImageIcon, color: "#d9662b", picture: f.recipe })),
    ...(sheet ? [{ key: sheet.id, at: sheet.updatedAt, href: `/app/library?file=${sheet.id}`, title: sheet.name, note: sheet.note, kind: "Table", icon: Table2, color: "#0a9a86" }] : []),
    ...runs.filter((r) => r.state !== "RUNNING").slice(0, 1).map((r) => ({ key: `r${r.id}`, at: r.startedAt, href: `/app/runs/${r.id}`, title: r.agent, note: r.summary || RUNS[r.state].name, kind: "Agent", icon: AGENTS[r.kind].icon, color: AGENTS[r.kind].color })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

function Recent() {
  const chats = api.useChatsQuery({});
  const docs = api.useDocsQuery({});
  const files = api.useFilesQuery({});
  const runs = api.useRunsQuery({});
  if (!chats.data || !docs.data || !files.data || !runs.data) return <Loading rows={4} className="grid-cols-2 lg:grid-cols-4" height="h-44" />;
  const items = recent(chats.data, docs.data, files.data.files, runs.data).slice(0, 8);
  if (!items.length) return <Empty title="Nothing here yet">Ask a question or add a file, and it will wait for you here.</Empty>;
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((x, i) => (
        <motion.li key={x.key} initial={{ opacity: 0, y: 26, rotateX: -14 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: 0.12 + i * 0.045, type: "spring", stiffness: 260, damping: 26 }} whileHover={{ y: -4 }} style={{ transformPerspective: 900 }}>
          <Link href={x.href} className="glass ring-focus relative flex h-44 flex-col overflow-hidden rounded-2xl p-4">
            {x.picture ? (
              <>
                <Picture recipe={x.picture} fill className="absolute inset-0" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-12 text-white"><span className="line-clamp-2 text-sm font-medium">{x.title}</span><span className="mt-0.5 block text-xs text-white/85">{ago(x.at)}</span></span>
              </>
            ) : (
              <>
                <KindMark icon={x.icon} color={x.color} className="size-8" />
                <span className="mt-3 line-clamp-2 text-sm leading-snug font-medium">{x.title}</span>
                <span className="mt-1 line-clamp-2 text-[0.8125rem] leading-snug text-soft">{x.note}</span>
                <span className="mt-auto text-xs text-soft">{x.kind}, {ago(x.at)}</span>
              </>
            )}
          </Link>
        </motion.li>
      ))}
    </ul>
  );
}

const QUICK: { name: string; icon: LucideIcon; href?: string; text?: string }[] = [
  { name: "Draw a picture", icon: ImageIcon, href: "/app/studio" },
  { name: "Write a document", icon: FileText, text: "Write a plan for " },
  { name: "Ask a table", icon: Table2, text: "Show revenue by month as a chart" },
  { name: "Talk", icon: AudioLines, href: "/app/voice" },
];

export function Home() {
  const me = useMe();
  const now = useNow();
  const router = useRouter();
  const { start } = useAsk();
  const busy = useStoreState((s) => !!s.ui.live[NEW]);
  const [text, setText] = useState("");
  const idea = useIdeas()[0];
  if (!me) return null;
  return (
    <div className="mx-auto max-w-5xl lg:pt-[9vh]">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} className="mx-auto max-w-2xl">
        <h1 className="display pt-8 text-center text-[2rem] sm:text-[2.75rem]">{now ? greeting(hourOf(now)) : "Hello"}, {firstName(me.user.name)}.</h1>
        <p className="mt-3 text-center text-soft">What are we making?</p>
        <Composer big className="mt-7" text={text} onText={setText} onSend={start} onStop={() => stopAnswer(NEW)} busy={busy} autoFocus placeholder={idea} />
        <div className="mt-4 flex flex-wrap justify-center gap-1.5">
          {QUICK.map((q) => <button key={q.name} type="button" onClick={() => (q.href ? router.push(q.href) : setText(q.text!))} className="glass-strong ring-focus inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[0.8125rem] transition-transform hover:-translate-y-0.5"><q.icon className="size-4 text-soft" aria-hidden />{q.name}</button>)}
        </div>
      </motion.div>
      {me.waiting > 0 && (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }} className="mx-auto mt-8 max-w-2xl">
          <Link href="/app/agents" className="glass-strong ring-focus flex items-center gap-3 rounded-2xl p-3 pr-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-warn-soft text-warn-ink"><BellRing className="size-[1.125rem]" aria-hidden /></span>
            <span className="min-w-0 flex-1 text-sm"><span className="font-medium">{plural(me.waiting, "thing waits", "things wait")} for your yes.</span> <span className="text-soft">An agent prepared {me.waiting === 1 ? "it" : "them"} and will not go on alone.</span></span>
            <span className="shrink-0 text-sm font-medium underline underline-offset-4">Look</span>
          </Link>
        </motion.div>
      )}
      <section className="mt-12">
        <h2 className="mb-4 text-lg font-medium tracking-tight">Pick up where you left off</h2>
        <Recent />
      </section>
    </div>
  );
}
