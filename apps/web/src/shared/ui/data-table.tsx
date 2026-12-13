import type { ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";

export interface DataTableColumn<Row> {
  key: string;
  header: string;
  align?: "start" | "end";
  render: (row: Row) => ReactNode;
}

export interface DataTableProps<Row extends { id: string }> {
  caption: string;
  columns: ReadonlyArray<DataTableColumn<Row>>;
  rows: readonly Row[];
  invalidRows?: ReadonlySet<string>;
  isCellInvalid?: (row: Row, columnKey: string) => boolean;
}

export function DataTable<Row extends { id: string }>({
  caption,
  columns,
  rows,
  invalidRows,
  isCellInvalid,
}: DataTableProps<Row>) {
  return (
    <div className="app-scrollbar overflow-x-auto rounded-sm border border-border">
      <table className="w-full border-collapse font-mono text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-sunken">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cx(
                  "h-8 px-2.5 font-sans text-2xs font-semibold tracking-[0.08em] whitespace-nowrap text-text-subtle uppercase",
                  column.align === "end" ? "text-right" : "text-left",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const rowInvalid = invalidRows?.has(row.id) ?? false;
            return (
              <tr
                key={row.id}
                data-invalid={rowInvalid || undefined}
                className={cx("border-t border-border", rowInvalid && "bg-danger-bg")}
              >
                {columns.map((column, index) => {
                  const cellInvalid = isCellInvalid?.(row, column.key) ?? false;
                  return (
                    <td
                      key={column.key}
                      data-invalid={cellInvalid || undefined}
                      className={cx(
                        "h-10 px-2.5 whitespace-nowrap",
                        column.align === "end" && "text-right",
                        index === 0 && rowInvalid ? "text-danger-text" : "text-text",
                        cellInvalid && "text-danger-text",
                      )}
                    >
                      {column.render(row)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
