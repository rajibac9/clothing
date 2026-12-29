import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { DataTable, type Column } from "@/components/tables/DataTable";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { PageHeader } from "@/components/layout/PageHeader";
import { useListState } from "@/hooks/useListState";
import type { ListParams, PaginatedResponse } from "@/types/api";

interface ResourceListPageProps<T> {
  /** Omit when the caller already renders its own page-level heading
   * (e.g. a tabbed page like PaymentsListPage) -- no empty <h1>. */
  title?: string;
  description?: string;
  queryKey: string;
  /** Needed when a page has two lists: they share one address. */
  name?: string;
  listFn: (params: ListParams) => Promise<PaginatedResponse<T>>;
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  searchPlaceholder?: string;
  emptyTitle: string;
  emptyDescription?: string;
  headerAction?: ReactNode;
  onRowClick?: (row: T) => void;
  extraFilters?: ReactNode;
  emptyAction?: ReactNode;
}

/**
 * The reference implementation every "list of records" page in this app
 * is built from -- search/sort/pagination state (useListState) wired to
 * a real backend list() call via TanStack Query, rendered through the
 * one shared DataTable. A module reaches for this directly when it has
 * nothing more than a list + optional create button; Products/Inventory
 * compose the same pieces by hand where a page needs more (bulk actions,
 * a detail drawer, ...) -- see docs/frontend/FRONTEND_ARCHITECTURE.md.
 */
export function ResourceListPage<T>({
  title,
  description,
  queryKey,
  name,
  listFn,
  columns,
  rowKey,
  searchPlaceholder,
  emptyTitle,
  emptyDescription,
  headerAction,
  onRowClick,
  extraFilters,
  emptyAction,
}: ResourceListPageProps<T>) {
  const list = useListState("", name);

  const { data, isLoading, isError, error, isPlaceholderData } = useQuery({
    queryKey: [queryKey, list.params],
    queryFn: () => listFn(list.params),
    placeholderData: (prev) => prev,
  });

  return (
    <div className="flex flex-col gap-4">
      {title && <PageHeader title={title} description={description} action={headerAction} />}
      {!title && headerAction && <div className="flex justify-end">{headerAction}</div>}
      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={rowKey}
        isLoading={isLoading}
        isUpdating={isPlaceholderData}
        isError={isError}
        error={error}
        count={data?.count ?? 0}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        ordering={list.ordering}
        onSort={list.toggleOrdering}
        emptyTitle={list.search ? `Nothing matches “${list.search}”` : emptyTitle}
        emptyDescription={list.search ? undefined : emptyDescription}
        emptyAction={
          list.search ? (
            <Button variant="outline" onClick={() => list.setSearch("")}>
              Clear the search
            </Button>
          ) : (
            (emptyAction ?? headerAction)
          )
        }
        onRowClick={onRowClick}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={list.search} onChange={list.setSearch} placeholder={searchPlaceholder} />
            {extraFilters}
          </div>
        }
      />
    </div>
  );
}
