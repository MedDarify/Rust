"use client";

import { Download } from "lucide-react";
import { CollectedArea, NameBars, VisitBars } from "@/components/charts/charts";
import { Choices, Empty, Load, PageHead, Panel } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { count, percent, plural, usd, usdShort } from "@/lib/format";
import { useParam } from "@/lib/hooks";
import { dayShort, WEEKDAYS } from "@/lib/time";
import type { Reports } from "@/lib/types";
import { api } from "@/store/api";

const DAYS = ["7", "30", "90"] as const;

/** A cell that starts with one of these would run as a formula in a spreadsheet. */
const cell = (v: string | number | null) => {
  const t = String(v ?? "");
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
function save(r: Reports) {
  const money = new Map(r.collected.map((c) => [c.day, c.cents]));
  const rows = [["Day", "Visits done", "No-shows", "Cancelled", "Collected (USD)"], ...r.visits.map((v) => [v.day, v.done, v.missed, v.cancelled, ((money.get(v.day) ?? 0) / 100).toFixed(2)])];
  const url = URL.createObjectURL(new Blob([rows.map((x) => x.map(cell).join(",")).join("\n")], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `wardline-${r.days}-days.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const [days, setDays] = useParam<(typeof DAYS)[number]>("days", "30", DAYS);
  const q = api.useReportsQuery(Number(days));
  const r = q.data;
  return (
    <>
      <PageHead title="Reports" note={r?.visits.length ? `${dayShort(r.visits[0].day)} to today` : undefined}>
        <Choices label="Time" value={days} onChange={setDays} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
        {r && <Button variant="outline" size="lg" onClick={() => save(r)}><Download />Save as CSV</Button>}
      </PageHead>
      <Load q={q} rows={4}>{(d) => d.visits.length ? <Charts r={d} /> : <Empty title="No visits in this time" className="bg-sheet">Pick a longer time, or come back after the first clinic day.</Empty>}</Load>
    </>
  );
}

function Charts({ r }: { r: Reports }) {
  const collected = r.collected.reduce((n, c) => n + c.cents, 0);
  const done = r.visits.reduce((n, v) => n + v.done, 0);
  const lost = r.visits.reduce((n, v) => n + v.missed + v.cancelled, 0);
  const denied = r.denials.reduce((n, d) => n + d.cents, 0);
  const longest = [...r.weekdays].sort((a, b) => b.min - a.min)[0];
  return (
    <div className="grid gap-4 lg:gap-5 xl:grid-cols-6">
      <Panel title="Money collected" note={`${usd(Math.round(collected / 100) * 100)} in total. Today is not over yet.`} className="xl:col-span-3"><CollectedArea days={r.collected} /></Panel>
      <Panel title="Visits" note={`${count(done)} done, ${count(lost)} lost to cancellations and no-shows`} className="xl:col-span-3"><VisitBars days={r.visits} /></Panel>
      <Panel title="Departments" className="xl:col-span-4">
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="text-left text-xs text-soft"><tr className="border-b [&_th]:pb-2.5 [&_th]:font-medium"><th scope="col">Department</th><th scope="col" className="text-right">Visits</th><th scope="col" className="text-right">No-shows</th><th scope="col" className="text-right">Average wait</th><th scope="col" className="text-right">Paid so far</th></tr></thead>
            <tbody>{r.departments.map((d) => <tr key={d.name} className="figure border-b last:border-0 [&_td]:py-3"><td className="font-medium">{d.name}</td><td className="text-right">{count(d.visits)}</td><td className="text-right">{d.missed ?? 0}%</td><td className="text-right">{d.wait === null ? "No data" : `${Math.round(d.wait)} min`}</td><td className="text-right">{usdShort(d.cents)}</td></tr>)}</tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Who paid" className="xl:col-span-2">{r.payers.length ? <NameBars rows={r.payers.map((p) => ({ name: p.name, value: p.cents, text: usdShort(p.cents), note: `${Math.round(percent(p.cents, collected))}%` }))} /> : <p className="text-sm text-soft">No payments in this time.</p>}</Panel>
      <Panel title="Busiest doctors" note="Share of their clinic hours spent in visits" className="xl:col-span-2"><NameBars total={100} rows={[...r.doctors].sort((a, b) => b.used - a.used).map((d) => ({ name: d.name, value: d.used, text: `${Math.round(d.used)}%`, note: plural(d.visits, "visit") }))} /></Panel>
      <Panel title="Why payers say no" note={denied ? `${usdShort(denied)} was denied at first` : undefined} className="xl:col-span-2">{r.denials.length ? <NameBars color="var(--warn)" rows={r.denials.map((d) => ({ name: d.name, value: d.n, text: plural(d.n, "claim"), note: usdShort(d.cents) }))} /> : <p className="text-sm text-soft">No denials in this time.</p>}</Panel>
      <Panel title="Wait by weekday" note={longest ? `${["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][longest.dow]} are the slowest` : undefined} className="xl:col-span-2"><NameBars rows={[...r.weekdays].sort((a, b) => ((a.dow + 6) % 7) - ((b.dow + 6) % 7)).map((w) => ({ name: WEEKDAYS[w.dow], value: w.min, text: `${Math.round(w.min * 10) / 10} min`, color: w === longest ? "var(--warn)" : undefined }))} /></Panel>
    </div>
  );
}
