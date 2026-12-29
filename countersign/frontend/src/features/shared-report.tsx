"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Logo } from "@/components/art/logo";
import { Load } from "@/components/shared/bits";
import { api } from "@/lib/api";
import { day } from "@/lib/format";
import type { Report } from "@/lib/types";
import { ReportView } from "./report-view";

export function SharedReportPage() {
  const { token } = useParams<{ token: string }>();
  const q = useQuery({ queryKey: ["report", token], queryFn: () => api<Report>(`/report/${token}`), staleTime: Infinity });
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <Load q={q}>
        {(r) => (
          <>
            <header className="mb-6"><h1 className="wide text-3xl font-semibold">{r.store}, week of {day(r.from)}</h1><p className="mt-1 text-soft">{day(r.from)} to {day(r.to)}, against the 7 days before.</p></header>
            <ReportView r={r} />
          </>
        )}
      </Load>
      <footer className="mt-10 flex items-center gap-3 text-sm text-soft"><Link href="/" aria-label="Countersign"><Logo className="text-base" /></Link>made this report.</footer>
    </main>
  );
}
