import { useMemo, useState } from "react";

import { useDebouncedValue } from "./useDebouncedValue";

/**
 * Shared search/sort/pagination state for any list page (spec section 44)
 * -- one hook every feature's list page uses instead of re-deriving page
 * numbers and query params by hand. Always server-side: the returned
 * `params` object is passed straight to the resource's `list()` service
 * call, never used to filter/sort/paginate an array already in memory
 * (spec sections 67-69 -- large datasets stay on the server).
 */
export function useListState(initialOrdering = "") {
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [search, setSearchRaw] = useState("");
  const [ordering, setOrdering] = useState(initialOrdering);
  const [filters, setFilters] = useState<Record<string, string>>({});

  const debouncedSearch = useDebouncedValue(search);

  const setSearch = (value: string) => {
    setSearchRaw(value);
    setPage(1);
  };

  const setFilter = (key: string, value: string | undefined) => {
    setFilters((prev) => {
      const next = { ...prev };
      if (value === undefined || value === "") delete next[key];
      else next[key] = value;
      return next;
    });
    setPage(1);
  };

  const toggleOrdering = (field: string) => {
    setOrdering((prev) => (prev === field ? `-${field}` : field));
  };

  const params = useMemo(
    () => ({
      page,
      page_size: pageSize,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(ordering ? { ordering } : {}),
      ...filters,
    }),
    [page, pageSize, debouncedSearch, ordering, filters],
  );

  return { page, setPage, pageSize, search, setSearch, ordering, toggleOrdering, filters, setFilter, params };
}
