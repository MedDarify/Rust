"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { WEEKDAYS } from "@/constant/labels";
import { cn } from "@/lib/utils";
import { addDays, addMonths, formatDate, formatMonthYear, startOfWeek, today } from "@/utils/format";

const MOVES: Record<string, (day: string) => string> = {
  ArrowLeft: (day) => addDays(day, -1),
  ArrowRight: (day) => addDays(day, 1),
  ArrowUp: (day) => addDays(day, -7),
  ArrowDown: (day) => addDays(day, 7),
  Home: startOfWeek,
  End: (day) => addDays(startOfWeek(day), 6),
  PageUp: (day) => addMonths(day, -1),
  PageDown: (day) => addMonths(day, 1),
};

/** One month. Days are strings like "2026-12-25"; `min` is the first one that can be picked. */
export function Calendar({
  value,
  min,
  onSelect,
}: {
  value: string | null;
  min?: string;
  onSelect: (day: string) => void;
}) {
  const now = today();
  const [cursor, setCursor] = useState(value ?? (min && min > now ? min : now));
  const grid = useRef<HTMLDivElement>(null);
  const byKeyboard = useRef(false);

  // After an arrow key, focus follows to the new day, also into another month.
  useEffect(() => {
    if (!byKeyboard.current) return;
    byKeyboard.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
  }, [cursor]);

  const month = cursor.slice(0, 7);
  const first = startOfWeek(`${month}-01`);
  const weeks = Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(first, week * 7 + day)),
  );

  return (
    <div className="w-64">
      <div className="mb-2 flex items-center justify-between">
        <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => setCursor(addMonths(cursor, -1))}>
          <ChevronLeft />
        </Button>
        <p aria-live="polite" className="font-medium">
          {formatMonthYear(cursor)}
        </p>
        <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => setCursor(addMonths(cursor, 1))}>
          <ChevronRight />
        </Button>
      </div>
      <div
        ref={grid}
        role="grid"
        aria-label={formatMonthYear(cursor)}
        onKeyDown={(event) => {
          const move = MOVES[event.key];
          if (!move) return;
          event.preventDefault();
          const next = move(cursor);
          if (next === cursor) return;
          byKeyboard.current = true;
          setCursor(next);
        }}
      >
        <div role="row" className="grid grid-cols-7">
          {WEEKDAYS.map((day) => (
            <span key={day} role="columnheader" className="pb-1 text-center text-xs text-muted-foreground">
              {day}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} role="row" className="grid grid-cols-7">
            {week.map((day) => (
              <div key={day} role="gridcell" aria-selected={day === value}>
                <button
                  type="button"
                  data-day={day}
                  tabIndex={day === cursor ? 0 : -1}
                  aria-label={formatDate(day)}
                  aria-current={day === now ? "date" : undefined}
                  aria-disabled={!!min && day < min}
                  onClick={() => {
                    if (min && day < min) return;
                    onSelect(day);
                  }}
                  className={cn(
                    "grid h-9 w-full place-items-center rounded-lg text-sm tabular-nums outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-35",
                    !day.startsWith(month) && "text-muted-foreground",
                    day === now && "font-semibold text-primary underline underline-offset-4",
                    day === value && "bg-primary font-semibold text-primary-foreground no-underline hover:bg-primary",
                  )}
                >
                  {Number(day.slice(8))}
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
