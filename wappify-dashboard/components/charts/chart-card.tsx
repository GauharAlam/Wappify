"use client";

import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { cn } from "@/lib/utils";

export interface ChartTable {
  columns: string[];
  rows: (string | number)[][];
}

/** A chart that can always be read as a table instead. */
export function ChartCard({
  title,
  description,
  table,
  aside,
  className,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  table: ChartTable;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className={cn("min-w-0 p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-bold">{title}</h2>
          {description && <p className="mt-0.5 text-soft">{description}</p>}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="-mr-1.5 -mt-1"
          aria-pressed={asTable}
          aria-label={asTable ? `Show ${title} as a chart` : `Show ${title} as a table`}
          onClick={() => setAsTable(!asTable)}
        >
          {asTable ? <BarChart3 /> : <Table2 />}
        </Button>
      </div>
      {!asTable && aside && <div className="mt-3">{aside}</div>}
      <div className="mt-5">{asTable ? <DataTable {...table} label={title} /> : children}</div>
    </Card>
  );
}

function DataTable({ columns, rows, label }: ChartTable & { label: string }) {
  return (
    <div className="max-h-80 overflow-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="num w-full">
        <thead className="sticky top-0 bg-surface text-left text-xs text-soft">
          <tr>
            {columns.map((column, index) => (
              <th key={column} scope="col" className={cn("border-b border-line pb-2 font-semibold", index > 0 && "pl-4 text-right")}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, column) => (
                <td key={column} className={cn("py-2", column > 0 && "pl-4 text-right")}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
