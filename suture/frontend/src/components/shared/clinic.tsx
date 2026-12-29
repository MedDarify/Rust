"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addMonths, lastMonth, monthName, today } from "@/lib/time";
import { api } from "@/store/api";
import { Filter } from "./bits";

export function useClinics() {
  const { data } = api.useClinicsQuery();
  const clinics = data?.clinics ?? [];
  return { clinics, nameOf: (id: string) => clinics.find((c) => c.id === id)?.name ?? "", options: clinics.map((c) => ({ value: c.id, label: c.name })) };
}

export function ClinicFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { options } = useClinics();
  return <Filter label="Clinic" value={value} onChange={onChange} options={options} all="All clinics" />;
}

/** One month back or forward. */
export function MonthPick({ value, onChange, months = 12 }: { value: string; onChange: (v: string) => void; months?: number }) {
  const now = today().slice(0, 7);
  return (
    <div className="flex items-center rounded-lg border bg-sheet">
      <Button variant="ghost" size="icon" aria-label="The month before" disabled={value <= addMonths(now, -months)} onClick={() => onChange(addMonths(value, -1))}><ChevronLeft /></Button>
      <span className="min-w-28 text-center text-sm font-medium">{monthName(value)}</span>
      <Button variant="ghost" size="icon" aria-label="The next month" disabled={value >= now} onClick={() => onChange(addMonths(value, 1))}><ChevronRight /></Button>
    </div>
  );
}
export { lastMonth };
