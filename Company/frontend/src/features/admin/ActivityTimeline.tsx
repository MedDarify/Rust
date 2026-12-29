"use client";

import { LogIn, Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";

import { PersonAvatar } from "@/components/shared/Person";
import { PersonLink } from "@/components/shared/PersonLink";
import { ENTITY_LABEL } from "@/constant/labels";
import { cn } from "@/lib/utils";
import type { Activity } from "@/types/analytics";
import { formatDate, formatTime, plural, toDay, today } from "@/utils/format";

const MARK: Record<string, [LucideIcon, string]> = {
  create: [Plus, "bg-chart-1"],
  update: [Pencil, "bg-work text-work-foreground"],
  delete: [Trash2, "bg-overdue text-card"],
  sign_in: [LogIn, "bg-muted-foreground"],
};

function dayName(day: string) {
  return day === today() ? "Today" : day === today(-1) ? "Yesterday" : formatDate(day);
}

/** "Gave …" reads as "gave …" after a name. */
const sentence = (summary: string) => summary.charAt(0).toLowerCase() + summary.slice(1);

/** The log as a line through each day, newest first. */
export function ActivityTimeline({ items, showCompany }: { items: Activity[]; showCompany?: boolean }) {
  const days = [...Map.groupBy(items, (item) => toDay(new Date(item.created_at)))];
  return (
    <div className="flex flex-col gap-6 px-5 pt-2 pb-5">
      {days.map(([day, list]) => (
        <section key={day} aria-label={dayName(day)}>
          <div className="flex items-baseline justify-between border-b pb-2">
            <h3 className="text-sm font-medium">{dayName(day)}</h3>
            <p className="text-xs text-muted-foreground">{plural(list.length, "action")} on this page</p>
          </div>
          <ol>
            {list.map((item, index) => {
              const [Icon, tone] = MARK[item.action] ?? MARK.update;
              return (
                <li key={item.id} className="relative flex gap-3.5 pt-3.5">
                  {index < list.length - 1 && (
                    <span aria-hidden className="absolute top-13 -bottom-2 left-4 w-px -translate-x-1/2 bg-border" />
                  )}
                  <span className="relative h-fit shrink-0">
                    <PersonAvatar name={item.actor_name} />
                    <span
                      className={cn(
                        "absolute -right-2 -bottom-2 grid size-4 place-items-center rounded-full text-card ring-2 ring-card",
                        tone,
                      )}
                    >
                      <Icon aria-hidden className="size-2.5" strokeWidth={3} />
                    </span>
                  </span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="[&>a]:inline">
                      {item.actor_id ? (
                        <PersonLink id={item.actor_id} name={item.actor_name} />
                      ) : (
                        <span className="font-medium">{item.actor_name}</span>
                      )}{" "}
                      {sentence(item.summary)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {ENTITY_LABEL[item.entity] ?? item.entity}
                      {showCompany && item.company_name && `, ${item.company_name}`}
                    </p>
                  </div>
                  <time dateTime={item.created_at} className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatTime(item.created_at)}
                  </time>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
