"use client";

import { motion } from "motion/react";
import { useId } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** A few choices side by side; the highlight slides to the chosen one. */
export function Segmented<T extends string | number>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; icon?: LucideIcon }>;
  className?: string;
}) {
  const id = useId();
  return (
    <fieldset className={cn("flex w-fit rounded-full bg-muted p-1", className)}>
      <legend className="sr-only">{label}</legend>
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <label
          key={option}
          className={cn(
            "relative flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring [&_svg]:size-4",
            option === value ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <input
            type="radio"
            name={id}
            className="sr-only"
            checked={option === value}
            onChange={() => onChange(option)}
          />
          {option === value && (
            <motion.span
              aria-hidden
              layoutId={id}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
              className="absolute inset-0 rounded-full bg-primary"
            />
          )}
          <span className="relative flex items-center gap-1.5">
            {Icon && <Icon aria-hidden />}
            {text}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
