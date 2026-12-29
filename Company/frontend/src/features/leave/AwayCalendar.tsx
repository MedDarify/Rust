"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { Person } from "@/components/shared/Person";
import { Button } from "@/components/ui/button";
import { LEAVE_KIND_LABEL } from "@/constant/labels";
import { cn } from "@/lib/utils";
import type { LeaveRequest } from "@/types/types";
import { addDays, daysBetween, formatDay, startOfWeek, today } from "@/utils/format";

const DAYS = 28;

/** Four weeks of who is away. A solid bar is approved, a striped one still waits for an answer. */
export function AwayCalendar({ leave }: { leave: LeaveRequest[] }) {
  const [start, setStart] = useState(startOfWeek(today()));
  const end = addDays(start, DAYS - 1);
  const days = Array.from({ length: DAYS }, (_, index) => addDays(start, index));
  const shown = leave.filter(
    (item) => (item.status === "APPROVED" || item.status === "PENDING") && item.start_date <= end && item.end_date >= start,
  );
  const people = [...Map.groupBy(shown, (item) => item.employee_id).values()].sort((a, b) =>
    Math.min(...a.map((item) => Date.parse(item.start_date))) - Math.min(...b.map((item) => Date.parse(item.start_date))),
  );
  const now = days.indexOf(today());

  return (
    <section aria-label="Who is away" className="overflow-hidden rounded-2xl bg-card">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 p-5">
        <div className="mr-auto">
          <h2 className="font-display text-xl font-medium tracking-tight">Who is away</h2>
          <p aria-live="polite" className="mt-0.5 text-sm text-muted-foreground">
            {formatDay(start)} to {formatDay(end)}
          </p>
        </div>
        <ul className="flex gap-4 text-sm text-muted-foreground">
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-3 w-5 rounded-full bg-brand" /> Approved
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="stripes h-3 w-5 rounded-full" /> Waiting
          </li>
        </ul>
        <div className="flex gap-1">
          <Button variant="outline" size="icon" aria-label="Earlier" onClick={() => setStart(addDays(start, -14))}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" onClick={() => setStart(startOfWeek(today()))}>
            Today
          </Button>
          <Button variant="outline" size="icon" aria-label="Later" onClick={() => setStart(addDays(start, 14))}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      {people.length === 0 ? (
        <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">Everyone is in during these four weeks.</p>
      ) : (
        <div className="overflow-x-auto border-t">
          <div className="min-w-[58rem] pb-2">
            <div aria-hidden className="flex">
              <span className="sticky left-0 z-10 w-52 shrink-0 bg-card" />
              <div className="grid flex-1 grid-cols-[repeat(28,minmax(0,1fr))] py-2 text-center text-xs text-muted-foreground tabular-nums">
                {days.map((day, index) => (
                  <span key={day} className={cn(index === now && "font-semibold text-primary")}>
                    {Number(day.slice(8))}
                    {index % 7 === 0 && <span className="block">{formatDay(day).split(" ")[1]}</span>}
                  </span>
                ))}
              </div>
            </div>
            <ul>
              {people.map((items) => (
                <li key={items[0].employee_id} className="flex border-t">
                  <div className="sticky left-0 z-10 flex w-52 shrink-0 items-center bg-card px-5 py-2 text-sm">
                    <Person id={items[0].employee_id} name={items[0].employee_name} detail={items[0].department_name} />
                  </div>
                  <div className="relative grid flex-1 grid-cols-[repeat(28,minmax(0,1fr))] items-center">
                    {days.map((day, index) => (
                      <span
                        key={day}
                        aria-hidden
                        style={{ gridColumn: index + 1, gridRow: 1 }}
                        className={cn(
                          "h-full border-l",
                          index % 7 > 4 && "bg-muted/70",
                          index === now && "border-l-2 border-l-primary",
                        )}
                      />
                    ))}
                    {items.map((item) => {
                      const from = Math.max(0, daysBetween(start, item.start_date) - 1);
                      const to = Math.min(DAYS, daysBetween(start, item.end_date));
                      const text = `${LEAVE_KIND_LABEL[item.kind]}, ${formatDay(item.start_date)} to ${formatDay(item.end_date)}`;
                      return (
                        <span
                          key={item.id}
                          title={text}
                          style={{ gridColumn: `${from + 1} / ${to + 1}`, gridRow: 1 }}
                          className={cn(
                            "relative mx-0.5 truncate rounded-full px-3 py-1.5 text-xs font-medium",
                            item.status === "APPROVED" ? "bg-brand text-brand-foreground" : "stripes text-foreground",
                          )}
                        >
                          {to - from > 2 ? LEAVE_KIND_LABEL[item.kind] : <span aria-hidden>&nbsp;</span>}
                          <span className="sr-only">
                            {text}, {item.status === "APPROVED" ? "approved" : "waiting"}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
