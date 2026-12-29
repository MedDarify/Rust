"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, SearchX, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ApiError } from "@/core/http";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/utils/format";
import { EmptyState, ErrorState, LoadingRows } from "./States";

export interface Column<T> {
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Makes the column sortable. */
  sort?: (row: T) => string | number;
  numeric?: boolean;
  /** Tailwind classes, for example "hidden md:table-cell". */
  className?: string;
}

interface DataTableProps<T> {
  label: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  error?: ApiError;
  onRetry?: () => void;
  empty: { icon: LucideIcon; title: string; text?: string; action?: React.ReactNode };
  /** True when a search or filter is on, so an empty list says "no match". */
  filtered?: boolean;
  pageSize?: number;
}

export function DataTable<T>({
  label,
  columns,
  rows,
  rowKey,
  error,
  onRetry,
  empty,
  filtered,
  pageSize = 15,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<{ column: number; down: boolean } | null>(null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const by = sort && columns[sort.column].sort;
    if (!rows || !by) return rows ?? [];
    return [...rows].sort((a, b) => {
      const [x, y] = [by(a), by(b)];
      const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort.down ? -order : order;
    });
  }, [rows, sort, columns]);

  if (error && !rows) return <ErrorState error={error} onRetry={onRetry} />;
  if (!rows) return <LoadingRows />;
  if (rows.length === 0) {
    return filtered ? (
      <EmptyState icon={SearchX} title="Nothing matches">
        Try another word or clear the filters.
      </EmptyState>
    ) : (
      <EmptyState icon={empty.icon} title={empty.title} action={empty.action}>
        {empty.text}
      </EmptyState>
    );
  }

  const pages = Math.ceil(sorted.length / pageSize);
  const current = Math.min(page, pages - 1);
  const visible = sorted.slice(current * pageSize, (current + 1) * pageSize);

  return (
    <div>
      <Table aria-label={label}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((column, index) => {
              const active = sort?.column === index;
              const Arrow = sort?.down ? ArrowDown : ArrowUp;
              return (
                <TableHead
                  key={column.header || index}
                  aria-sort={active ? (sort.down ? "descending" : "ascending") : undefined}
                  className={cn("px-4", column.numeric && "text-right", column.className)}
                >
                  {column.sort ? (
                    <button
                      type="button"
                      onClick={() => setSort({ column: index, down: active ? !sort.down : !!column.numeric })}
                      className="inline-flex items-center gap-1 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {column.header}
                      {active && <Arrow aria-hidden className="size-3.5" />}
                    </button>
                  ) : (
                    column.header || <span className="sr-only">Actions</span>
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((row) => (
            <TableRow key={rowKey(row)}>
              {columns.map((column, index) => (
                <TableCell
                  key={column.header || index}
                  className={cn("px-4 py-3", column.numeric && "text-right tabular-nums", column.className)}
                >
                  {column.cell(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {pages > 1 && (
        <Pager
          page={current}
          pages={pages}
          total={sorted.length}
          pageSize={pageSize}
          onChange={setPage}
        />
      )}
    </div>
  );
}

/** `page` counts from zero. */
export function Pager({
  page,
  pages,
  total,
  pageSize,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}) {
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 border-t px-4 py-3 text-sm text-muted-foreground">
      <span>
        {formatNumber(page * pageSize + 1)} to {formatNumber(Math.min(total, (page + 1) * pageSize))} of{" "}
        {formatNumber(total)}
      </span>
      <span className="flex gap-1">
        <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={page === 0} onClick={() => onChange(page - 1)}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={page >= pages - 1} onClick={() => onChange(page + 1)}>
          <ChevronRight />
        </Button>
      </span>
    </nav>
  );
}
