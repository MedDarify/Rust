"use client";

import { PreviewCard } from "@base-ui/react/preview-card";
import { Building2, ClipboardList, Mail } from "lucide-react";
import Link from "next/link";
import useSWR from "swr";

import { Skeleton } from "@/components/ui/skeleton";
import { request, type ApiError } from "@/core/http";
import type { Employee } from "@/types/types";
import { plural } from "@/utils/format";
import { PersonAvatar } from "./Person";

/** A name that shows who someone is when you rest the pointer on it. */
export function PersonLink({ id, name }: { id: string; name: string }) {
  return (
    <PreviewCard.Root>
      <PreviewCard.Trigger
        delay={350}
        render={<Link href={`/dashboard/employees/${id}`} />}
        className="block truncate rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        {name}
      </PreviewCard.Trigger>
      <PreviewCard.Portal>
        <PreviewCard.Positioner sideOffset={8} align="start" className="isolate z-50">
          <PreviewCard.Popup className="w-72 origin-(--transform-origin) rounded-xl bg-popover p-4 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 transition-[scale,opacity] duration-150 data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0 motion-reduce:transition-none">
            <Details id={id} name={name} />
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

/** Only on screen while the card is open, so names in a long list cost nothing. */
function Details({ id, name }: { id: string; name: string }) {
  const { data, error } = useSWR<Employee, ApiError>(`/api/employees/${id}`, request);
  return (
    <>
      <div className="flex items-center gap-3">
        <PersonAvatar name={name} className="size-11" />
        <div className="min-w-0">
          <p className="truncate font-medium">{name}</p>
          <p className="truncate text-muted-foreground">{data ? data.job_title || data.username : error ? "" : "Loading"}</p>
        </div>
      </div>
      {data ? (
        <ul className="mt-3 flex flex-col gap-2 border-t pt-3 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
          <li className="flex items-center gap-2.5">
            <Building2 aria-hidden />
            <span className="truncate">
              {data.department_name}, {data.building_name}
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <ClipboardList aria-hidden />
            {plural(data.open_task_count, "open task")}
          </li>
          <li className="flex items-center gap-2.5">
            <Mail aria-hidden />
            <span className="truncate">{data.email}</span>
          </li>
        </ul>
      ) : error ? (
        <p className="mt-3 text-muted-foreground">{error.message}</p>
      ) : (
        <Skeleton className="mt-3 h-20" />
      )}
    </>
  );
}
