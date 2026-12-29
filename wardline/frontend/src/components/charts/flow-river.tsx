import { count, percent } from "@/lib/format";
import type { FlowCounts } from "@/lib/types";

const X = [0, 250, 500, 750, 1000];
const H = 170;
const BAR = 9;
/** A band from one bar to the next. The two edges bend halfway. */
const band = (x1: number, a1: number, b1: number, x2: number, a2: number, b2: number) => {
  const m = (x1 + x2) / 2;
  return `M${x1} ${a1}C${m} ${a1} ${m} ${a2} ${x2} ${a2}V${b2}C${m} ${b2} ${m} ${b1} ${x1} ${b1}Z`;
};
const min = (n: number | null) => (n === null ? "No data" : `${Math.round(n)} min`);

/** Where booked patients go, from the booking to the checkout. The height of a band is the number of people. */
export function FlowRiver({ flow }: { flow: FlowCounts }) {
  const h = (n: number) => (flow.booked ? (n / flow.booked) * H : 0);
  const direct = Math.max(0, flow.seen - flow.diagnostics);
  const gap = 10;
  const top = 6;
  const lost = flow.cancelled + flow.missed;
  const dia = h(flow.diagnostics);
  const dir = h(direct);
  const stages = [
    { name: "Booked", n: flow.booked },
    { name: "Checked in", n: flow.checkedIn },
    { name: "Seen", n: flow.seen },
    { name: "Diagnostics", n: flow.diagnostics },
    { name: "Checked out", n: flow.done },
  ];
  return (
    <div>
      <ol className="grid gap-2 sm:grid-cols-5 sm:gap-0">
        {stages.map((s, i) => (
          <li key={s.name} className={`flex items-baseline justify-between gap-2 max-sm:border-b max-sm:pb-2 sm:block ${i === 4 ? "sm:text-right" : i ? "sm:pl-1" : ""}`}>
            <span className="block text-xs text-soft">{s.name}</span>
            <span><span className="numeral text-lg">{count(s.n)}</span>{i > 0 && <span className="figure ml-1.5 text-xs text-soft">{Math.round(percent(s.n, flow.booked))}%</span>}</span>
          </li>
        ))}
      </ol>
      <svg viewBox={`0 0 1000 ${H + gap + top + 6}`} preserveAspectRatio="none" className="mt-2 hidden h-40 w-full sm:block" aria-hidden>
        <defs>
          <linearGradient id="r1" x1="0" x2="1"><stop offset="0" stopColor="var(--glow-b)" stopOpacity="0.38" /><stop offset="1" stopColor="var(--glow-a)" stopOpacity="0.42" /></linearGradient>
          <linearGradient id="r2" x1="0" x2="1"><stop offset="0" stopColor="var(--glow-a)" stopOpacity="0.42" /><stop offset="1" stopColor="var(--glow-a)" stopOpacity="0.2" /></linearGradient>
        </defs>
        <path d={band(X[0] + BAR, top, top + h(flow.checkedIn), X[1], top, top + h(flow.checkedIn))} fill="url(#r1)" />
        {/* Cancelled and missed visits fall out of the river and end. */}
        <path d={band(X[0] + BAR, top + h(flow.booked - lost), top + H, X[1] - 60, top + H + gap - 4, top + H + gap - 4 + Math.max(3, h(lost) * 0.4))} fill="var(--quiet)" opacity="0.6" />
        <path d={band(X[1] + BAR, top, top + h(flow.seen), X[2], top, top + h(flow.seen))} fill="url(#r2)" />
        <path d={band(X[2] + BAR, top, top + dia, X[3], top, top + dia)} fill="var(--glow-a)" opacity="0.6" />
        <path d={band(X[2] + BAR, top + dia, top + dia + dir, X[3], top + dia + gap, top + dia + gap + dir)} fill="url(#r2)" />
        <path d={band(X[3] + BAR, top, top + dia, X[4] - BAR, top, top + dia)} fill="var(--glow-a)" opacity="0.45" />
        <path d={band(X[3] + BAR, top + dia + gap, top + dia + gap + dir, X[4] - BAR, top + dia, top + dia + dir)} fill="url(#r2)" />
        {[[X[0], top, H], [X[1], top, h(flow.checkedIn)], [X[2], top, h(flow.seen)], [X[3], top + dia + gap, dir], [X[4] - BAR, top, h(flow.done)]].map(([x, y, height], i) => <rect key={i} x={x} y={y} width={BAR} height={Math.max(0, height)} rx="3" fill="var(--ink)" />)}
        <rect x={X[3]} y={top} width={BAR} height={dia} rx="3" fill="var(--glow-b)" />
      </svg>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-soft">
        <span><b className="figure font-medium text-ink">{count(flow.cancelled)}</b> cancelled</span>
        <span><b className="figure font-medium text-ink">{count(flow.missed)}</b> did not come</span>
        <span><b className="figure font-medium text-ink">{count(direct)}</b> went straight to checkout</span>
      </p>
    </div>
  );
}

/** The middle value of the time people spend at each step. */
export function StageTimes({ flow }: { flow: FlowCounts }) {
  const rows = [{ name: "Waiting", n: flow.waitMin }, { name: "Visit", n: flow.visitMin }, { name: "Diagnostics", n: flow.diagnosticsMin }, { name: "Checkout", n: flow.checkoutMin }];
  const most = Math.max(1, ...rows.map((r) => r.n ?? 0));
  return (
    <dl className="grid gap-4 py-2 sm:min-h-52 sm:content-center">
      {rows.map((r) => (
        <div key={r.name} className="grid grid-cols-[6rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-sm">
          <dt className="text-soft">{r.name}</dt>
          <div aria-hidden className="h-7 rounded-lg bg-well"><div className={`h-full rounded-lg ${r.name === "Waiting" ? "bg-ink" : "bg-brand"}`} style={{ width: `${((r.n ?? 0) / most) * 100}%` }} /></div>
          <dd className="figure text-right font-medium">{min(r.n)}</dd>
        </div>
      ))}
    </dl>
  );
}
