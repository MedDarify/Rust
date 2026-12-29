"use client";

import { ChartColumn, Download, Table2 } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { downloadCsv } from "@/utils/csv";

type Cell = string | number | null;

interface ChartCardProps {
  title: string;
  description?: React.ReactNode;
  /** The same numbers as rows, for reading exactly and for downloading. */
  table: { header: string[]; rows: Cell[][] };
  empty?: boolean;
  emptyText?: string;
  className?: string;
  children: React.ReactNode;
}

export function ChartCard({ title, description, table, empty, emptyText, className, children }: ChartCardProps) {
  const [asTable, setAsTable] = useState(false);

  return (
    <section aria-label={title} className={cn("flex min-w-0 flex-col rounded-2xl bg-card p-5 sm:p-6", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-medium tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {!empty && (
          <div className="flex shrink-0 gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${asTable ? "Show chart" : "Show table"}: ${title}`}
              title={asTable ? "Show chart" : "Show table"}
              onClick={() => setAsTable(!asTable)}
            >
              {asTable ? <ChartColumn /> : <Table2 />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Download CSV: ${title}`}
              title="Download CSV"
              onClick={() => downloadCsv(`${title.toLowerCase().replaceAll(" ", "-")}.csv`, table.header, table.rows)}
            >
              <Download />
            </Button>
          </div>
        )}
      </div>
      {empty ? (
        <EmptyState icon={ChartColumn} title="Nothing to show yet">
          {emptyText}
        </EmptyState>
      ) : asTable ? (
        <div className="max-h-80 overflow-auto">
          <Table aria-label={title}>
            <TableHeader>
              <TableRow>
                {table.header.map((name, index) => (
                  <TableHead key={name} className={index ? "text-right" : undefined}>
                    {name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((row, index) => (
                <TableRow key={index}>
                  {row.map((value, column) => (
                    <TableCell key={column} className={column ? "text-right tabular-nums" : undefined}>
                      {value ?? "None"}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
