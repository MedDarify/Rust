"use client";

import { Building2, ClipboardList, Network, Search, User, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useApi } from "@/core/use-api";
import { cn } from "@/lib/utils";
import type { SearchHit } from "@/types/types";
import { useCommands } from "./commands";

const KIND: Record<SearchHit["kind"], { icon: LucideIcon; label: string; href: (id: string) => string }> = {
  employee: { icon: User, label: "Person", href: (id) => `/dashboard/employees/${id}` },
  task: { icon: ClipboardList, label: "Task", href: (id) => `/dashboard/tasks?task=${id}` },
  department: { icon: Network, label: "Department", href: (id) => `/dashboard/departments/${id}` },
  building: { icon: Building2, label: "Building", href: (id) => `/dashboard/buildings/${id}` },
};

/** Opens with the button or with ⌘K / Ctrl+K. */
export function SearchBox() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <Button
        variant="outline"
        aria-label="Search"
        onClick={() => setOpen(true)}
        className="h-10 border-transparent px-3 text-muted-foreground 2xl:w-52 2xl:justify-start"
      >
        <Search />
        <span className="hidden 2xl:inline">Search</span>
        <kbd className="ml-auto hidden font-sans text-xs 2xl:inline">⌘K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false} className="top-24 translate-y-0 gap-0 p-0 sm:max-w-lg">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">
            Find people, tasks, departments and buildings, open a page or run a command. Use the arrow keys to choose.
          </DialogDescription>
          <SearchPanel onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

interface Option {
  id: string;
  group: string;
  icon: LucideIcon;
  title: string;
  detail?: string;
  tag?: string;
  run: () => void;
}

/** Without a word it lists what you can do; with one it also searches the company. */
function SearchPanel({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const commands = useCommands();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wanted = useDeferredValue(query.trim());
  const { data, error } = useApi<SearchHit[]>(wanted ? "/api/search" : null, { q: wanted });

  const words = wanted.toLowerCase();
  const options: Option[] = [
    ...(wanted ? (data ?? []) : []).map((hit) => ({
      id: `${hit.kind}-${hit.id}`,
      group: "In your company",
      icon: KIND[hit.kind].icon,
      title: hit.title,
      detail: hit.detail,
      tag: KIND[hit.kind].label,
      run: () => router.push(KIND[hit.kind].href(hit.id)),
    })),
    ...commands
      .filter((command) => `${command.label} ${command.words ?? ""}`.toLowerCase().includes(words))
      .map((command) => ({ id: command.id, group: command.group, icon: command.icon, title: command.label, run: command.run })),
  ];
  const chosen = Math.min(active, options.length - 1);
  const groups = [...new Set(options.map((option) => option.group))];

  const choose = (index: number) => {
    setActive(index);
    document.getElementById(`search-${index}`)?.scrollIntoView({ block: "nearest" });
  };
  const go = (option: Option | undefined) => {
    if (!option) return;
    onDone();
    option.run();
  };

  return (
    <div>
      <div className="flex items-center gap-3 border-b px-4">
        <Search aria-hidden className="size-4 text-muted-foreground" />
        <input
          autoFocus
          role="combobox"
          aria-label="Search or run a command"
          aria-expanded={options.length > 0}
          aria-controls="search-results"
          aria-activedescendant={options.length ? `search-${chosen}` : undefined}
          placeholder="Find a person or task, or type what to do"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              if (options.length) choose((chosen + step + options.length) % options.length);
            }
            if (event.key === "Enter") {
              event.preventDefault();
              go(options[chosen]);
            }
          }}
          className="h-12 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
      </div>
      <div id="search-results" role="listbox" aria-label="Results" className="max-h-96 overflow-y-auto p-1.5">
        {groups.map((group) => (
          <div key={group} role="group" aria-label={group} className="pb-1.5">
            <p aria-hidden className="px-3 pt-2 pb-1 text-xs text-muted-foreground">
              {group}
            </p>
            {options.map((option, index) => {
              if (option.group !== group) return null;
              const Icon = option.icon;
              return (
                <div
                  key={option.id}
                  id={`search-${index}`}
                  role="option"
                  aria-selected={index === chosen}
                  onPointerMove={() => setActive(index)}
                  onClick={() => go(option)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5",
                    index === chosen && "bg-primary text-primary-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-4 shrink-0 opacity-70" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{option.title}</span>
                    {option.detail && <span className="block truncate text-xs opacity-75">{option.detail}</span>}
                  </span>
                  {option.tag && <span className="text-xs opacity-75">{option.tag}</span>}
                </div>
              );
            })}
          </div>
        ))}
        {options.length === 0 && (
          <p role="status" className="px-4 py-6 text-center text-sm text-muted-foreground">
            {error ? error.message : data ? `Nothing matches “${wanted}”.` : "Searching"}
          </p>
        )}
      </div>
      <p aria-hidden className="hidden gap-5 border-t px-4 py-2.5 text-xs text-muted-foreground sm:flex">
        <span>↑ ↓ to move</span>
        <span>Enter to open</span>
        <span>Esc to close</span>
      </p>
    </div>
  );
}
