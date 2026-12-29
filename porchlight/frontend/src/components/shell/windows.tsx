"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { Face } from "@/components/shared/face";
import { ChannelTag, SearchField } from "@/components/shared/bits";
import { useCalm } from "@/lib/hooks";
import { addDays, fieldTime, minuteFrom, momentOf, today } from "@/lib/time";
import { show, useStoreDispatch, useStoreState } from "@/store";
import { api, type Customer } from "@/store/api";
import type { Channel, PersonLine } from "@/gen/views";
import { Finder } from "./finder";

/** The windows that can be opened from every page. */
export function Windows() {
  const open = useStoreState((s) => s.ui.open);
  return (
    <>
      <Finder />
      {open === "practice" && <Practice />}
      {open === "person" && <NewPerson />}
      {open === "visit" && <NewVisit />}
    </>
  );
}
function useClose() {
  const dispatch = useStoreDispatch();
  return () => void dispatch(show(null));
}

const CUSTOMERS: { id: Customer; channel: Channel; title: string; shows: string }[] = [
  { id: "patio", channel: "PHONE", title: "Elena wants a patio", shows: "Your phone helper asks questions and books a visit" },
  { id: "question", channel: "CHAT", title: "Owen asks two questions", shows: "One answer is approved. The other one waits for you" },
  { id: "price", channel: "PHONE", title: "Ruth asks for a price", shows: "Helpers never give a price. You get a note to call" },
  { id: "tree", channel: "CHAT", title: "Sam has an old tree", shows: "A chat that ends with a visit" },
  { id: "letter", channel: "EMAIL", title: "Iris writes from a hotel", shows: "An email gets a reply with times to choose" },
  { id: "stop", channel: "PHONE", title: "Somebody says stop", shows: "This person is left alone from now on" },
];
function Practice() {
  const close = useClose();
  const router = useRouter();
  const [who, setWho] = useState<Customer>("patio");
  const [pretend, { isLoading, error }] = api.usePretendMutation();
  return (
    <FormDialog
      open
      wide
      onClose={close}
      title="Who should call?"
      note="These people are made up. Everything else is real: the message goes through Kafka to your helpers and back."
      submit="Start"
      busy={isLoading}
      error={otherError(error, [])}
      onSubmit={async () => {
        const { data } = await pretend(who);
        if (!data) return;
        close();
        router.push(`/app/conversations/${data.id}`);
      }}
    >
      <div role="radiogroup" aria-label="Pretend customers" className="grid gap-2 sm:grid-cols-2">
        {CUSTOMERS.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={who === c.id} onClick={() => setWho(c.id)} className={cn("ring-focus grid gap-1 rounded-xl border p-3 text-left", who === c.id ? "border-moss bg-moss-soft" : "hover:bg-panel")}>
            <span className="flex items-center justify-between gap-2 font-medium">{c.title}<ChannelTag channel={c.channel} /></span>
            <span className="text-soft">{c.shows}.</span>
          </button>
        ))}
      </div>
    </FormDialog>
  );
}

function NewPerson() {
  const close = useClose();
  const router = useRouter();
  const [add, { isLoading, error }] = api.useAddPersonMutation();
  const { values, text } = useForm({ name: "", phone: "", email: "", address: "", want: "" });
  return (
    <FormDialog
      open
      onClose={close}
      title="Add a person"
      submit="Add"
      busy={isLoading}
      error={otherError(error, ["name", "phone", "email", "address", "want"])}
      onSubmit={async () => {
        const { data } = await add(values);
        if (!data) return;
        close();
        router.push(`/app/people/${data.id}`);
      }}
    >
      <TextField label="Name" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Phone" type="tel" error={errorOf(error, "phone")} {...text("phone")} />
        <TextField label="Email" type="email" error={errorOf(error, "email")} {...text("email")} />
      </div>
      <TextField label="Address" error={errorOf(error, "address")} {...text("address")} />
      <TextField label="What do they want?" error={errorOf(error, "want")} {...text("want")} />
    </FormDialog>
  );
}

/** Finds a person by name. */
function PickPerson({ value, onChange, error }: { value: PersonLine | null; onChange: (p: PersonLine | null) => void; error?: string }) {
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim(), 160);
  const { data } = api.usePeopleQuery({ q: calm });
  if (value) return (
    <div className="flex items-center gap-2.5 rounded-xl bg-panel p-2.5"><Face face={value.face} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{value.name}</span><span className="block truncate text-soft">{value.phone ?? value.email ?? ""}</span></span><button type="button" className="ring-focus rounded-sm font-medium text-moss-ink" onClick={() => onChange(null)}>Change</button></div>
  );
  return (
    <div className="grid gap-1.5">
      <p className="font-medium">Who?</p>
      <SearchField label="Search by name or phone" value={q} onChange={setQ} />
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <ul className="quiet-scroll grid max-h-44 overflow-y-auto">
        {data?.people.filter((p) => !p.leaveAlone).slice(0, 8).map((p) => <li key={p.id}><button type="button" onClick={() => onChange(p)} className="ring-focus flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-panel"><Face face={p.face} className="size-7" /><span className="truncate">{p.name}</span><span className="ml-auto truncate text-soft">{p.phone ?? p.email}</span></button></li>)}
      </ul>
    </div>
  );
}
const LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240, 480].map((m) => ({ value: String(m), label: m < 60 ? `${m} minutes` : `${m / 60} ${m === 60 ? "hour" : "hours"}` }));
function NewVisit() {
  const close = useClose();
  const personId = useStoreState((s) => s.ui.personId);
  const at = useStoreState((s) => s.ui.at);
  const known = api.usePersonQuery(personId ?? "", { skip: !personId }).data;
  const [picked, setPicked] = useState<PersonLine | null>(null);
  const [changed, setChanged] = useState(false);
  const person = changed ? picked : (picked ?? known ?? null);
  const [add, { isLoading, error }] = api.useAddVisitMutation();
  const { values, text, set } = useForm({ title: "First visit", place: "", day: at?.day ?? addDays(today(), 1), time: fieldTime(at?.minute ?? 9 * 60), minutes: "45" });
  const place = values.place || (known && !changed ? known.address : "");
  const who = errorOf(error, "personId") ? "Pick a person." : undefined;
  return (
    <FormDialog
      open
      onClose={close}
      title="Book a visit"
      submit="Book"
      busy={isLoading}
      error={otherError(error, ["personId", "title", "place", "start"])}
      onSubmit={async () => {
        const { data } = await add({ personId: person?.id ?? "", title: values.title, place, start: momentOf(values.day, minuteFrom(values.time)), minutes: Number(values.minutes) });
        if (data) close();
      }}
    >
      <PickPerson value={person} error={who} onChange={(p) => (setPicked(p), setChanged(true))} />
      <TextField label="What is it about?" error={errorOf(error, "title")} {...text("title")} />
      <TextField label="Where?" error={errorOf(error, "place")} {...text("place")} value={place} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <TextField label="Day" type="date" className="col-span-2 sm:col-span-1" error={errorOf(error, "start")} {...text("day")} />
        <TextField label="Time" type="time" step={900} {...text("time")} />
        <PickField label="How long" value={values.minutes} onChange={(m) => set("minutes", m)} options={LENGTHS} />
      </div>
    </FormDialog>
  );
}
