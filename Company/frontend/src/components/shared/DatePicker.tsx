"use client";

import { CalendarDays } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { addDays, formatDate, formatDay, startOfWeek, today } from "@/utils/format";
import { Calendar } from "./Calendar";

/** The dates people pick most. */
const shortcuts = () => [
  { label: "Today", day: today() },
  { label: "Tomorrow", day: today(1) },
  { label: "Next Monday", day: addDays(startOfWeek(today()), 7) },
  { label: "In two weeks", day: today(14) },
];

/** A button that opens a month with shortcuts beside it. */
export function DatePicker({
  value,
  onChange,
  min,
  clearable,
  trigger,
  children,
}: {
  value: string | null;
  onChange: (day: string | null) => void;
  min?: string;
  clearable?: boolean;
  /** The button to open it with. */
  trigger: React.ReactElement;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const pick = (day: string | null) => {
    onChange(day);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent
        ref={panel}
        align="start"
        aria-label="Choose a date"
        initialFocus={() => panel.current?.querySelector<HTMLElement>('[data-day][tabindex="0"]') ?? true}
        className="w-auto max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-xl p-3 sm:flex-row"
      >
        <div className="flex flex-wrap gap-1 sm:w-48 sm:flex-col sm:border-r sm:pr-3">
          {shortcuts().map(({ label, day }) => (
            <Button
              key={label}
              variant="ghost"
              disabled={!!min && day < min}
              onClick={() => pick(day)}
              className="justify-between font-normal"
            >
              {label}
              <span className="hidden text-xs text-muted-foreground sm:inline">{formatDay(day)}</span>
            </Button>
          ))}
          {clearable && value && (
            <Button variant="ghost" onClick={() => pick(null)} className="justify-start font-normal sm:mt-auto">
              No date
            </Button>
          )}
        </div>
        <Calendar value={value} min={min} onSelect={pick} />
      </PopoverContent>
    </Popover>
  );
}

/** A date in a form. Its value is sent as "2026-12-25", or empty. */
export function DateField({
  label,
  name,
  defaultValue = null,
  value: controlled,
  onChange,
  min,
  clearable,
}: {
  label: string;
  name: string;
  defaultValue?: string | null;
  value?: string | null;
  onChange?: (day: string | null) => void;
  min?: string;
  clearable?: boolean;
}) {
  const id = useId();
  const [own, setOwn] = useState(defaultValue);
  const value = controlled === undefined ? own : controlled;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <input type="hidden" name={name} value={value ?? ""} />
      <DatePicker
        value={value}
        min={min}
        clearable={clearable}
        onChange={(day) => {
          setOwn(day);
          onChange?.(day);
        }}
        trigger={
          <Button
            id={id}
            variant="outline"
            className={cn("h-9 justify-between border-input bg-card font-normal", !value && "text-muted-foreground")}
          />
        }
      >
        {value ? formatDate(value) : "Pick a date"}
        <CalendarDays className="text-muted-foreground" />
      </DatePicker>
    </div>
  );
}
