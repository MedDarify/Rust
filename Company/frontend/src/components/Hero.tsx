"use client";

import { motion, LayoutGroup } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { PersonAvatar } from "@/components/shared/Person";
import { BLANK, saveDraft, useDraft } from "@/core/draft";
import { useSignedIn } from "@/core/visitor";
import { NEXT_STEP } from "@/features/tasks/use-move-task";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types/types";

/** The headline is the board: three states of work, each wider and further along. */
const STAGES: Array<{ status: TaskStatus; line: string; look: string; chip: string }> = [
  { status: "TODO", line: "Hand it out.", look: "bg-card lg:w-[78%]", chip: "bg-background hover:bg-muted" },
  { status: "IN_PROGRESS", line: "See it move.", look: "tile-ink [animation-delay:120ms] lg:w-[89%]", chip: "bg-white/14 hover:bg-white/24" },
  { status: "DONE", line: "Know it’s done.", look: "tile-green [animation-delay:240ms]", chip: "bg-black/10 hover:bg-black/18" },
];

const TASKS: Array<{ id: number; title: string; who: string; status: TaskStatus }> = [
  { id: 1, title: "Order laptops", who: "Marcus Lee", status: "TODO" },
  { id: 2, title: "Inspect the lift", who: "Dana Roy", status: "TODO" },
  { id: 3, title: "Fix the badge reader", who: "Sam Okoro", status: "IN_PROGRESS" },
  { id: 4, title: "Welcome new hires", who: "Priya Nair", status: "DONE" },
];

export default function Hero() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const { draft } = useDraft(BLANK);
  const [tasks, setTasks] = useState(TASKS);

  const advance = (id: number) =>
    setTasks((now) => now.map((task) => (task.id === id ? { ...task, status: NEXT_STEP[task.status].status } : task)));

  return (
    <section className="mx-auto max-w-[88rem] px-3 pt-8 pb-20 sm:px-6 sm:pt-14">
      <h1 className="sr-only">Hand it out. See it move. Know it’s done.</h1>
      <LayoutGroup>
        <div className="flex flex-col gap-2 sm:gap-3">
          {STAGES.map(({ status, line, look, chip }) => (
            <div
              key={status}
              className={cn(
                "flex min-h-40 animate-fill flex-col justify-center gap-x-8 gap-y-4 rounded-[2.5rem] px-6 py-6 sm:rounded-[3rem] sm:px-10 lg:min-h-44 lg:flex-row lg:items-center lg:justify-between",
                look,
              )}
            >
              <p aria-hidden className="shrink-0 font-display text-5xl leading-none font-medium tracking-tight sm:text-7xl xl:text-8xl">
                {line}
              </p>
              <ul className="flex min-h-11 flex-wrap gap-2 lg:max-w-md lg:justify-end">
                {tasks
                  .filter((task) => task.status === status)
                  .map((task) => (
                    <motion.li key={task.id} layoutId={`hero-${task.id}`} transition={{ type: "spring", stiffness: 360, damping: 34 }}>
                      <button
                        type="button"
                        onClick={() => advance(task.id)}
                        aria-label={`${NEXT_STEP[status].action}: ${task.title}`}
                        className={cn(
                          "flex h-11 items-center gap-2.5 rounded-full pr-4 pl-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                          chip,
                        )}
                      >
                        <PersonAvatar name={task.who} />
                        {task.title}
                      </button>
                    </motion.li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </LayoutGroup>

      <div className="mt-8 grid items-end gap-x-12 gap-y-8 px-3 sm:px-10 lg:mt-12 lg:grid-cols-[1fr_auto]">
        <p className="max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
          <span className="text-foreground">Press a task and it moves along.</span> Your buildings, teams, time off and tasks
          work the same way: you always see what waits, what is moving and what is finished.
        </p>
        {signedIn ? (
          <Link href="/dashboard" className="btn btn-primary h-14 px-8 text-base">
            Open dashboard
          </Link>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              router.push("/sign-up");
            }}
            className="flex w-full max-w-md items-center rounded-full bg-card p-1.5 pl-6 focus-within:ring-2 focus-within:ring-ring lg:w-md"
          >
            <input
              aria-label="Your company’s name"
              placeholder="Your company’s name"
              maxLength={60}
              value={draft.company}
              onChange={(event) => saveDraft({ ...draft, company: event.target.value })}
              className="h-11 w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
            />
            <button type="submit" className="btn btn-primary shrink-0">
              Create it
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
