"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Overview } from "@/types/analytics";

/** First steps for a new company. It goes away by itself once they are all done. */
export function SetupChecklist({ totals }: { totals: Overview["totals"] }) {
  const steps = [
    { title: "Add a building", text: "Every department needs an address.", href: "/dashboard/buildings", action: "Add a building", done: totals.buildings > 0 },
    { title: "Add a department", text: "A team with its own people and tasks.", href: "/dashboard/departments", action: "Add a department", done: totals.departments > 0 },
    { title: "Add your people", text: "They get their own username and see what fits their role.", href: "/dashboard/employees?new=1", action: "Add a person", done: totals.employees > 1 },
    { title: "Give out a task", text: "The person you choose gets a notification.", href: "/dashboard/tasks?new=1", action: "New task", done: totals.tasks > 0 },
    { title: "Finish a task", text: "Start it, then mark it as finished.", href: "/dashboard/tasks", action: "Open tasks", done: totals.done_tasks > 0 },
  ];
  const done = steps.filter((step) => step.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((step) => !step.done);

  return (
    <section aria-label="Finish setting up" className="rounded-2xl bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="font-display text-xl font-medium tracking-tight">Finish setting up</h2>
        <p className="text-sm text-muted-foreground">
          {done} of {steps.length} done
        </p>
      </div>
      <div aria-hidden className="mt-3 flex gap-1.5">
        {steps.map((step, index) => (
          <span key={step.title} className={cn("h-3 flex-1 rounded-full", index < done ? "bg-brand" : "bg-foreground/12")} />
        ))}
      </div>
      <ol className="mt-4 divide-y">
        {steps.map((step, index) => (
          <li key={step.title} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5">
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full border text-sm font-medium",
                step.done ? "border-transparent bg-brand text-brand-foreground" : index === next && "border-transparent bg-work text-work-foreground",
              )}
            >
              {step.done ? <Check aria-label="Done" className="size-4" /> : index + 1}
            </span>
            <div className="min-w-0 flex-1 basis-52">
              <p className={cn("font-medium", step.done && "text-muted-foreground")}>{step.title}</p>
              {!step.done && <p className="text-sm text-muted-foreground">{step.text}</p>}
            </div>
            {!step.done && (
              <Link href={step.href} className={buttonVariants({ variant: index === next ? "default" : "outline" })}>
                {step.action} <ArrowRight aria-hidden />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
