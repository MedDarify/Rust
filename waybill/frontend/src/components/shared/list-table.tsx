"use client";

import Link from "next/link";
import { cn } from "cn";

export type Column<T> = {
  name: string;
  cell: (row: T) => React.ReactNode;
  /** Numbers line up on the right. */
  right?: boolean;
  /** Hidden until the screen is this wide. */
  from?: "md" | "lg" | "xl";
};
const FROM = { md: "hidden md:table-cell", lg: "hidden lg:table-cell", xl: "hidden xl:table-cell" };

/**
 * A list where a whole row opens a page. The first column holds the real link.
 * On a phone only the first and last column stay, so `small` can add the rest under the first.
 */
export function ListTable<T extends { id: string }>({ label, rows, columns, href, small }: { label: string; rows: T[]; columns: Column<T>[]; href?: (row: T) => string; small?: (row: T) => React.ReactNode }) {
  const place = (c: Column<T>, i: number) => cn(c.from && FROM[c.from], c.right && "text-right", i === 0 ? "pl-2 sm:pl-3" : "pl-3", i === columns.length - 1 && "pr-2 sm:pr-3");
  return (
    <div className="overflow-hidden rounded-2xl bg-panel p-1.5">
      <table className="w-full text-[0.8125rem]">
        <caption className="sr-only">{label}</caption>
        <thead className="text-left text-xs text-soft">
          <tr>{columns.map((c, i) => <th key={c.name} scope="col" className={cn("h-10 font-medium whitespace-nowrap", place(c, i))}>{c.name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={cn("relative bg-sheet [&:first-child>td:first-child]:rounded-tl-xl [&:first-child>td:last-child]:rounded-tr-xl [&:last-child>td:first-child]:rounded-bl-xl [&:last-child>td:last-child]:rounded-br-xl [&:not(:last-child)>td]:border-b", href && "hover:bg-muted")}>
              {columns.map((c, i) => (
                <td key={c.name} className={cn("h-13 py-2 align-middle", i === 0 && "w-full max-w-0 md:w-auto md:max-w-72", place(c, i))}>
                  {i === 0 && href ? <Link href={href(r)} className="block rounded-sm outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{c.cell(r)}</Link> : c.cell(r)}
                  {i === 0 && small && <div className="mt-1 text-xs text-soft md:hidden">{small(r)}</div>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
