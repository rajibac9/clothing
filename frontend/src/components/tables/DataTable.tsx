import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import { Pagination } from "@/components/ui/Pagination";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Alert } from "@/components/ui/Alert";
import { cn } from "@/utils/cn";
import { friendlyErrorMessage } from "@/utils/apiError";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string | number;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  count: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  ordering?: string;
  onSort?: (field: string) => void;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  onRowClick?: (row: T) => void;
  toolbar?: ReactNode;
  selection?: {
    selectedKeys: Set<string | number>;
    onToggle: (key: string | number) => void;
    onToggleAll: (keys: (string | number)[]) => void;
  };
}

/**
 * The one reusable list-table implementation (spec section 44): search,
 * sort, pagination, column rendering, and every required UI state
 * (loading/empty/error) live here once. Every feature's list page is
 * this component plus a `columns` array and a service call -- never a
 * hand-rolled `<table>` per module.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading,
  isError,
  error,
  count,
  page,
  pageSize,
  onPageChange,
  ordering,
  onSort,
  emptyTitle,
  emptyDescription,
  emptyAction,
  onRowClick,
  toolbar,
  selection,
}: DataTableProps<T>) {
  const allKeys = rows?.map(rowKey) ?? [];
  const allSelected = selection ? allKeys.length > 0 && allKeys.every((k) => selection.selectedKeys.has(k)) : false;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {toolbar && <div className="border-b border-slate-100 p-3">{toolbar}</div>}

      {isError ? (
        <div className="p-4">
          <Alert variant="danger" title="Couldn't load this list">
            {friendlyErrorMessage(error)}
          </Alert>
        </div>
      ) : isLoading ? (
        <TableSkeleton cols={columns.length} />
      ) : !rows || rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {selection && (
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all rows"
                      checked={allSelected}
                      onChange={() => selection.onToggleAll(allKeys)}
                    />
                  </th>
                )}
                {columns.map((col) => {
                  const isSorted = ordering === col.key || ordering === `-${col.key}`;
                  return (
                    <th key={col.key} className={cn("px-4 py-2.5 font-medium", col.className)}>
                      {col.sortable && onSort ? (
                        <button
                          type="button"
                          onClick={() => onSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-slate-700"
                        >
                          {col.header}
                          {isSorted ? (
                            ordering?.startsWith("-") ? (
                              <ArrowDown className="h-3 w-3" />
                            ) : (
                              <ArrowUp className="h-3 w-3" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const key = rowKey(row);
                return (
                  <tr
                    key={key}
                    onClick={() => onRowClick?.(row)}
                    className={cn("text-slate-700", onRowClick && "cursor-pointer hover:bg-slate-50")}
                  >
                    {selection && (
                      <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label="Select row"
                          checked={selection.selectedKeys.has(key)}
                          onChange={() => selection.onToggle(key)}
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td key={col.key} className={cn("px-4 py-2.5", col.className)}>
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!isError && !isLoading && rows && rows.length > 0 && (
        <Pagination page={page} pageSize={pageSize} count={count} onPageChange={onPageChange} />
      )}
    </div>
  );
}
