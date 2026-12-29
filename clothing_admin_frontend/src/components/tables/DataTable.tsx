import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, type LucideIcon } from "lucide-react";

import { Pagination } from "@/components/ui/Pagination";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useLocation } from "react-router-dom";

import { sectionIcon } from "@/app/config/navigation";
import { Alert } from "@/components/ui/Alert";
import { cn } from "@/utils/cn";
import { friendlyErrorMessage } from "@/utils/apiError";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sortable?: boolean;
  /** Money and counts: they line up on the right. */
  numeric?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string | number;
  isLoading: boolean;
  /** New rows are on their way; the old ones stay, dimmed. */
  isUpdating?: boolean;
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
  emptyIcon?: LucideIcon;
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
  isUpdating,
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
  emptyIcon,
  onRowClick,
  toolbar,
  selection,
}: DataTableProps<T>) {
  const allKeys = rows?.map(rowKey) ?? [];
  const allSelected = selection ? allKeys.length > 0 && allKeys.every((k) => selection.selectedKeys.has(k)) : false;
  const [box, fits] = useFits();
  const { pathname, search } = useLocation();
  // Nothing was ever written down here and nobody is looking for anything: there is
  // nothing to search in, so the page says what belongs here instead.
  const untouched = rows?.length === 0 && count === 0 && !search;

  const onRowKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (e.target !== e.currentTarget) return; // a button inside the row answers for itself
    if (e.key === "Enter") {
      e.preventDefault();
      onRowClick?.(row);
    }
    const next = e.key === "ArrowDown" ? e.currentTarget.nextElementSibling : e.key === "ArrowUp" ? e.currentTarget.previousElementSibling : null;
    if (next) {
      e.preventDefault();
      (next as HTMLElement).focus();
    }
  };

  return (
    <div className="overflow-clip rounded-xl border border-slate-200 bg-surface shadow-card">
      {toolbar && !untouched && <div className="px-3 py-3 sm:px-4 sm:py-4">{toolbar}</div>}

      {isError ? (
        <div className="p-4">
          <Alert variant="danger" title="Couldn't load this list">
            {friendlyErrorMessage(error)}
          </Alert>
        </div>
      ) : isLoading || !rows ? (
        <TableSkeleton cols={columns.length} />
      ) : rows.length === 0 ? (
        <EmptyState icon={emptyIcon ?? sectionIcon(pathname)} title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <div ref={box} className={fits ? undefined : "overflow-x-auto"} tabIndex={fits ? undefined : 0}>
          {/* The phone layout changes `display`, which would drop the table's meaning: the roles keep it. */}
          <table role="table" aria-busy={isUpdating || undefined} className={cn("data-table w-full text-left text-sm transition-opacity", isUpdating && "opacity-55")}>
            <thead role="rowgroup" className={cn("border-b border-slate-200 bg-surface text-[13px] text-slate-500", fits && "sticky top-0 z-10 shadow-[0_1px_0_var(--color-slate-200)]")}>
              <tr role="row">
                {selection && (
                  <th role="columnheader" className="w-10">
                    <input type="checkbox" aria-label="Select all rows" checked={allSelected} onChange={() => selection.onToggleAll(allKeys)} />
                  </th>
                )}
                {columns.map((col) => {
                  const isSorted = ordering === col.key || ordering === `-${col.key}`;
                  const down = ordering?.startsWith("-");
                  return (
                    <th
                      key={col.key}
                      role="columnheader"
                      aria-sort={isSorted ? (down ? "descending" : "ascending") : undefined}
                      className={cn("whitespace-nowrap font-medium", col.numeric && "text-right", col.className)}
                    >
                      {col.sortable && onSort ? (
                        <button
                          type="button"
                          onClick={() => onSort(col.key)}
                          className={cn("inline-flex items-center gap-1 hover:text-slate-900", isSorted && "text-slate-900", col.numeric && "flex-row-reverse")}
                        >
                          {col.header}
                          {isSorted ? down ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                        </button>
                      ) : (
                        col.header || <span className="sr-only">Actions</span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody role="rowgroup" className="divide-y divide-slate-100">
              {rows.map((row) => {
                const key = rowKey(row);
                return (
                  <tr
                    key={key}
                    role="row"
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={() => onRowClick?.(row)}
                    onKeyDown={onRowClick && ((e) => onRowKeyDown(e, row))}
                    className={cn("text-slate-600", onRowClick && "cursor-pointer transition-colors hover:bg-slate-50 focus-visible:-outline-offset-2")}
                  >
                    {selection && (
                      <td role="cell" data-label="" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label="Select row"
                          checked={selection.selectedKeys.has(key)}
                          onChange={() => selection.onToggle(key)}
                        />
                      </td>
                    )}
                    {columns.map((col, i) => (
                      <td
                        key={col.key}
                        role="cell"
                        data-title={i === 0 || undefined}
                        data-label={i === 0 ? undefined : col.header}
                        className={cn(col.numeric && "whitespace-nowrap md:text-right", col.className)}
                      >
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

/** Whether the table fits its box. When it does the header can stick to the top
 * of the page; when it does not, the box scrolls sideways instead. */
function useFits() {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [fits, setFits] = useState(true);
  const was = useRef(true);

  useEffect(() => {
    const table = box?.querySelector("table");
    if (!box || !table || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => {
      const now = table.offsetWidth <= box.clientWidth + 1;
      if (now !== was.current) setFits((was.current = now));
    });
    watch.observe(box);
    watch.observe(table);
    return () => watch.disconnect();
  }, [box]);

  return [setBox, fits] as const;
}
