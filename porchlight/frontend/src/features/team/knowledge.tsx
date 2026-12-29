"use client";

import { BookOpenText, Clock4, Globe, MapPin, PenLine, Phone, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Blocks, Card, Choices, Empty, Load, PageHead, SearchField } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { AreaField, errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import type { AnswerView, Info } from "@/gen/views";
import { act } from "@/lib/act";
import { count, plural } from "@/lib/format";
import { useMe, useOwner, useParam } from "@/lib/hooks";
import { hoursText } from "@/lib/shop";
import { api } from "@/store/api";

const SHOWS = ["shop", "answers"] as const;
/** Everything the helpers know: a few facts about the shop, and the answers somebody approved. */
export function Knowledge() {
  const me = useMe();
  const owner = useOwner();
  const [which, pick] = useParam<(typeof SHOWS)[number]>("show", "shop", SHOWS);
  const q = api.useAnswersQuery();
  const [open, setOpen] = useState<"fact" | "answer" | null>(null);
  if (!me) return null;
  return (
    <Blocks>
      <PageHead back={{ href: "/app/team", name: "My AI team" }} title="Business info" note="What stands here is all your AI team knows. For everything else it asks you." action={which === "answers" ? <Button onClick={() => setOpen("answer")}><Plus />Add an answer</Button> : owner && <Button onClick={() => setOpen("fact")}><Plus />Add a fact</Button>} />
      <Choices label="What to show" value={which} onChange={pick} options={[{ value: "shop", label: "About the shop", count: me.shop.info.length }, { value: "answers", label: "Approved answers", count: q.data?.approved.length }]} />
      {which === "shop" ? <Facts info={me.shop.info} /> : <Load q={q} rows={2}>{(d) => <Answers approved={d.approved} refused={d.refused} />}</Load>}
      {open === "fact" && <FactForm info={me.shop.info} close={() => setOpen(null)} />}
      {open === "answer" && <AnswerForm close={() => setOpen(null)} />}
    </Blocks>
  );
}

function Facts({ info }: { info: Info[] }) {
  const shop = useMe()?.shop;
  const owner = useOwner();
  const [edit, setEdit] = useState<number | null>(null);
  const [change, { isLoading }] = api.useChangeShopMutation();
  const [drop, setDrop] = useState<number | null>(null);
  if (!shop) return null;
  const basics = [
    { icon: Phone, name: "Phone", text: shop.phone || "No number yet" },
    { icon: MapPin, name: "Address", text: shop.address || "No address yet" },
    { icon: Globe, name: "Website", text: shop.website || "No website yet" },
    { icon: Clock4, name: "Open", text: hoursText(shop.hours) },
  ];
  return (
    <>
      <Card title={shop.name} note={shop.about} action={owner && <Button variant="soft" size="sm" nativeButton={false} render={<Link href="/app/settings" />}>Change</Button>}>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{basics.map((b) => <li key={b.name} className="flex gap-2.5 text-sm"><span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-well text-soft"><b.icon className="size-4" /></span><span className="min-w-0"><span className="block text-xs text-soft">{b.name}</span><span className="block break-words">{b.text}</span></span></li>)}</ul>
      </Card>
      {info.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {info.map((f, i) => (
            <li key={i} className="card flex flex-col gap-4 p-4">
              <p className="flex-1">{f.text}</p>
              <div className="flex items-center justify-between gap-2 text-sm text-soft"><span className="min-w-0 truncate">{f.source}</span>{owner && <span className="flex"><Button variant="ghost" size="icon-sm" aria-label={`Change “${f.text}”`} onClick={() => setEdit(i)}><PenLine /></Button><Button variant="ghost" size="icon-sm" aria-label={`Delete “${f.text}”`} onClick={() => setDrop(i)}><Trash2 /></Button></span>}</div>
            </li>
          ))}
        </ul>
      ) : <Card><Empty icon={BookOpenText} title="No facts yet">Write down what customers often want to know, like “We lay turf from March to October”.</Empty></Card>}
      {edit !== null && info[edit] && <FactForm info={info} at={edit} close={() => setEdit(null)} />}
      <Confirm open={drop !== null} onClose={() => setDrop(null)} title="Delete this fact?" action="Delete" busy={isLoading} onConfirm={() => void act(change({ info: info.filter((_, i) => i !== drop) }), "Deleted").then(() => setDrop(null))}>Your AI team forgets it at once: “{drop !== null && info[drop]?.text}”</Confirm>
    </>
  );
}
function FactForm({ info, at, close }: { info: Info[]; at?: number; close: () => void }) {
  const old = at === undefined ? null : info[at];
  const { values, text } = useForm({ text: old?.text ?? "", topic: old?.topic ?? "" });
  const [change, { isLoading, error }] = api.useChangeShopMutation();
  return (
    <FormDialog
      open
      onClose={close}
      title={old ? "Change this fact" : "Add a fact"}
      submit={old ? "Save" : "Add"}
      busy={isLoading}
      error={otherError(error, [])}
      onSubmit={async () => {
        const next: Info = { topic: values.topic.trim() || values.text.trim().toLowerCase().slice(0, 80), text: values.text.trim(), source: old?.source ?? "Written by you" };
        if (await act(change({ info: old ? info.map((f, i) => (i === at ? next : f)) : [next, ...info] }), "Your team knows it now")) close();
      }}
    >
      <AreaField label="The fact, in one sentence" placeholder="We lay turf from March to October." maxLength={400} autoFocus {...text("text")} />
      <TextField label="Words people use for it" placeholder="lawn grass turf" hint="They help your team to find it." maxLength={80} {...text("topic")} />
    </FormDialog>
  );
}

function Answers({ approved, refused }: { approved: AnswerView[]; refused: AnswerView[] }) {
  const [typed, setTyped] = useState("");
  const [edit, setEdit] = useState<AnswerView | null>(null);
  const [drop, setDrop] = useState<AnswerView | null>(null);
  const [change] = api.useChangeAnswerMutation();
  const [remove, { isLoading }] = api.useDropAnswerMutation();
  const word = typed.trim().toLowerCase();
  const shown = approved.filter((a) => !word || `${a.question} ${a.text} ${a.quotes.join(" ")}`.toLowerCase().includes(word));
  return (
    <>
      <SearchField label="Search answers" value={typed} onChange={setTyped} className="w-full sm:w-64" />
      {shown.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {shown.map((a) => (
            <li key={a.id} className="card flex flex-col gap-2 p-4">
              <h2 className="font-semibold">{a.question}</h2>
              <p className="flex-1 text-[0.9375rem]">{a.text}</p>
              <div className="mt-1 flex items-center justify-between gap-2 text-sm text-soft"><span>Used {a.uses === 1 ? "once" : `${count(a.uses)} times`}</span><span className="flex"><Button variant="ghost" size="icon-sm" aria-label={`Change the answer to “${a.question}”`} onClick={() => setEdit(a)}><PenLine /></Button><Button variant="ghost" size="icon-sm" aria-label={`Delete the answer to “${a.question}”`} onClick={() => setDrop(a)}><Trash2 /></Button></span></div>
            </li>
          ))}
        </ul>
      ) : <Card><Empty icon={Search} title={word ? `No answer with “${typed.trim()}”` : "No answers yet"}>{!word && "Add the questions you hear every week."}</Empty></Card>}
      {refused.length > 0 && !word && (
        <Card title="Not used" note={`${plural(refused.length, "answer")} you said no to. Your team hands these questions to you.`}>
          <ul className="grid">{refused.map((a) => <li key={a.id} className="flex items-center gap-4 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.question}</span><span className="block truncate text-sm text-soft">{a.text || "No answer"}</span></span><Button variant="soft" size="sm" onClick={() => void act(change({ id: a.id, state: "WAITING" }), "Back on the list to check")}>Look again</Button></li>)}</ul>
        </Card>
      )}
      {edit && <AnswerForm answer={edit} close={() => setEdit(null)} />}
      <Confirm open={!!drop} onClose={() => setDrop(null)} title="Delete this answer?" action="Delete" busy={isLoading} onConfirm={() => drop && void act(remove(drop.id), "Deleted").then(() => setDrop(null))}>When somebody asks “{drop?.question}” again, your team will hand it to you.</Confirm>
    </>
  );
}
function AnswerForm({ answer: a, close }: { answer?: AnswerView; close: () => void }) {
  const { values, text } = useForm({ question: a?.question ?? "", text: a?.text ?? "" });
  const [add, one] = api.useAddAnswerMutation();
  const [change, two] = api.useChangeAnswerMutation();
  const error = one.error ?? two.error;
  return (
    <FormDialog
      open
      onClose={close}
      title={a ? "Change this answer" : "Add an answer"}
      submit={a ? "Save" : "Add"}
      busy={one.isLoading || two.isLoading}
      error={otherError(error, ["question", "text"])}
      onSubmit={async () => {
        const r = a ? await change({ id: a.id, ...values }) : await add(values);
        if (!r.error) close();
      }}
    >
      <TextField label="What do customers ask?" placeholder="Do you work in winter?" maxLength={200} autoFocus error={errorOf(error, "question")} {...text("question")} />
      <AreaField label="What should your team say?" maxLength={800} error={errorOf(error, "text")} {...text("text")} />
    </FormDialog>
  );
}
