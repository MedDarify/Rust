"use client";

import { Building2, Check, ClipboardList, Plus, Search, User } from "lucide-react";
import { useState } from "react";

import { TrendChart } from "@/components/charts/charts";
import { PersonAvatar } from "@/components/shared/Person";
import { cn } from "@/lib/utils";

/** Four things people do every day, small enough to try here. The names are made up. */
export default function Inside() {
  return (
    <section id="inside" className="scroll-mt-20">
      <div className="mx-auto max-w-[88rem] px-3 py-20 sm:px-6">
        <h2 className="max-w-4xl px-3 font-display text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:px-10 sm:text-7xl">
          Deal with it right where you see it.
        </h2>
        <p className="mt-6 max-w-xl px-3 text-lg leading-relaxed text-muted-foreground sm:px-10">
          Your overview lists what needs an answer, with the answer next to it. Go ahead, settle these.
        </p>
        <div className="mt-12 grid gap-3 lg:grid-cols-12">
          <Tile className="bg-card lg:col-span-7" title="One list of decisions" text="Late work and time off requests, oldest and soonest first.">
            <Decisions />
          </Tile>
          <Tile className="tile-ink lg:col-span-5" title="Two keys to anywhere" text="Press ⌘K or Ctrl K, then type a name or what you want to do.">
            <Commands />
          </Tile>
          <Tile className="bg-card lg:col-span-5" title="Nothing gets lost" text="The activity log keeps who did what, and when.">
            <Log />
          </Tile>
          <Tile className="tile-green lg:col-span-7" title="See who is away before you say yes" text="Approved days are solid, open requests are striped.">
            <Away />
          </Tile>
          <Tile className="tile-ink lg:col-span-12" title="Numbers you can read at a glance" text="Every chart also opens as a table and downloads as a file.">
            <TrendChart
              x="week"
              className="h-72"
              data={WEEKS.map(([opened, completed], index) => ({ week: `Week ${index + 1}`, opened, completed }))}
              series={[
                { key: "opened", label: "Given out", color: "var(--chart-2)" },
                { key: "completed", label: "Finished", color: "var(--chart-1)" },
              ]}
            />
          </Tile>
        </div>
      </div>
    </section>
  );
}

function Tile({
  title,
  text,
  className,
  children,
}: {
  title: string;
  text: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <article className={cn("flex min-w-0 flex-col justify-between gap-8 rounded-[2rem] p-6 sm:p-9", className)}>
      <div>
        <h3 className="font-display text-3xl font-medium tracking-tight">{title}</h3>
        <p className={"mt-2 text-muted-foreground"}>{text}</p>
      </div>
      {children}
    </article>
  );
}

const WEEKS = [[8, 5], [11, 7], [9, 10], [14, 9], [12, 13], [16, 12], [13, 15], [17, 14], [15, 18], [19, 17]];

const ITEMS = [
  { id: 1, count: "12", unit: "days late", title: "Inspect the lift", detail: "Sofia, Facilities", action: "Mark done", done: "Marked as done." },
  { id: 2, count: "3", unit: "days late", title: "Close the monthly accounts", detail: "Samir, Finance", action: "Mark done", done: "Marked as done." },
  { id: 3, count: "5", unit: "days", title: "Leila asks for 13 to 17 January", detail: "Vacation, People", action: "Approve", done: "Approved. Leila has been told." },
];

function Decisions() {
  const [settled, setSettled] = useState<number[]>([]);
  return (
    <div>
      <ul className="divide-y border-y">
        {ITEMS.map((item) => {
          const done = settled.includes(item.id);
          return (
            <li key={item.id} className="flex min-h-19 items-center gap-4 py-3">
              <span className="w-15 shrink-0">
                {done ? (
                  <span aria-hidden className="grid size-9 place-items-center rounded-full bg-brand text-brand-foreground">
                    <Check className="size-5" />
                  </span>
                ) : (
                  <span className="font-display text-3xl leading-none font-medium tracking-tight">
                    {item.count}
                    <span className="mt-1 block font-sans text-xs font-normal tracking-normal text-muted-foreground">{item.unit}</span>
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block font-medium", done && "text-muted-foreground")}>{item.title}</span>
                <span className="block text-sm text-muted-foreground" role={done ? "status" : undefined}>
                  {done ? item.done : item.detail}
                </span>
              </span>
              {/* As in the app: an answer to a request is final. */}
              {!(done && item.action === "Approve") && (
                <button
                  type="button"
                  aria-label={`${done ? "Undo" : item.action}: ${item.title}`}
                  onClick={() => setSettled(done ? settled.filter((id) => id !== item.id) : [...settled, item.id])}
                  className={cn(
                    "shrink-0 rounded-full px-4 py-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    done ? "border border-input hover:bg-muted" : "bg-primary text-primary-foreground hover:opacity-85",
                  )}
                >
                  {done ? "Undo" : item.action}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p aria-live="polite" className="mt-4 text-sm text-muted-foreground">
        {settled.length === ITEMS.length ? "All settled. That was the whole list." : `${ITEMS.length - settled.length} left`}
      </p>
    </div>
  );
}

const FOUND = [
  { icon: Plus, title: "Give out a new task", tag: "Do" },
  { icon: User, title: "Nadia Tazi", tag: "Person" },
  { icon: ClipboardList, title: "Order new badges", tag: "Task" },
  { icon: Building2, title: "North building", tag: "Building" },
];

function Commands() {
  return (
    <div role="img" aria-label="The command menu, with an action, a person, a task and a building found for the letter n" className="overflow-hidden rounded-2xl bg-white/8 text-sm">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Search className="size-4 text-muted-foreground" />
        <span>
          n<span className="ml-px inline-block h-4 w-px translate-y-0.5 bg-primary" />
        </span>
      </div>
      <ul className="p-1.5">
        {FOUND.map(({ icon: Icon, title, tag }, index) => (
          <li key={title} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5", index === 0 && "bg-primary text-primary-foreground")}>
            <Icon className="size-4 opacity-70" />
            <span className="flex-1 truncate font-medium">{title}</span>
            <span className="text-xs opacity-75">{tag}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LOG = [
  { name: "Nadia Tazi", text: "moved “Order new badges” to done", time: "10:42" },
  { name: "Omar Alaoui", text: "asked for time off", time: "10:05" },
  { name: "Leila Mansouri", text: "added a person to Finance", time: "09:31" },
];

function Log() {
  return (
    <ol>
      {LOG.map((item, index) => (
        <li key={item.name} className="relative flex gap-3.5 pb-5 last:pb-0">
          {index < LOG.length - 1 && <span aria-hidden className="absolute top-9 bottom-1 left-4 w-px bg-input" />}
          <PersonAvatar name={item.name} />
          <p className="min-w-0 flex-1 pt-1 text-sm">
            <span className="font-medium">{item.name}</span> {item.text}
          </p>
          <span className="pt-1 text-xs text-muted-foreground tabular-nums">{item.time}</span>
        </li>
      ))}
    </ol>
  );
}

const AWAY = [
  { name: "Omar", from: 1, to: 6, approved: true },
  { name: "Nadia", from: 4, to: 9, approved: false },
  { name: "Leila", from: 10, to: 15, approved: true },
];

function Away() {
  return (
    <div role="img" aria-label="Two weeks: Omar and Leila are away, Nadia's request overlaps with Omar's days" className="rounded-2xl bg-white/45 p-4 text-sm sm:p-6">
      <ul className="flex flex-col gap-2.5">
        {AWAY.map((person) => (
          <li key={person.name} className="grid grid-cols-[4rem_1fr] items-center gap-3">
            <span className="font-medium">{person.name}</span>
            <span className="grid h-9 grid-cols-14 overflow-hidden rounded-full bg-black/8">
              <span
                style={{ gridColumn: `${person.from} / ${person.to}` }}
                className={cn(
                  "m-1 grid place-items-center rounded-full text-xs font-medium",
                  person.approved ? "bg-ink text-white" : "stripes",
                )}
              >
                {person.approved ? "Vacation" : "Waiting"}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
