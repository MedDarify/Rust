"use client";

import { BLANK, useDraft } from "@/core/draft";
import { cn } from "@/lib/utils";

/** The new company, filling in while the form does: a department turns green once it has a name. */
export function CompanyPreview() {
  const { draft } = useDraft(BLANK);
  return (
    <div>
      <p className="truncate font-display text-3xl font-medium tracking-tight">{draft.company || "Your company"}</p>
      <ul className="mt-5 flex flex-col gap-2">
        {[...draft.floors].reverse().map((department, index) => (
          <li
            key={department.id}
            style={{ width: `${Math.min(100, 55 + index * 9)}%` }}
            className={cn(
              "flex h-14 items-center rounded-full px-7 font-medium transition-colors duration-300",
              department.name.trim() ? "bg-signal text-ink" : "border border-dashed border-input text-muted-foreground",
            )}
          >
            <span className="truncate">{department.name || "A department"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
