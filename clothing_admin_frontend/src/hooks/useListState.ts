import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useAddress } from "./useAddress";
import { useDebouncedValue } from "./useDebouncedValue";

const PAGE_SIZE = 25;

/**
 * Search, sorting and page of a list, kept in the address so that going back
 * from a record, reloading, or sending a colleague the link shows the same
 * list. `params` goes straight to the resource's `list()` call: the server
 * searches, sorts and pages, never the browser.
 *
 * Two lists on one page need a `name` each ("settled" -> `settled.page`).
 */
export function useListState(initialOrdering = "", name = "") {
  const [url, change] = useAddress();
  const prefix = name ? `${name}.` : "";
  const page = Math.max(1, Number.parseInt(url.get(`${prefix}page`) ?? "", 10) || 1);
  const ordering = url.get(`${prefix}sort`) ?? initialOrdering;
  const saved = url.get(`${prefix}q`) ?? "";

  const write = useCallback(
    (changes: Record<string, string | null>) => {
      change((next) => {
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(prefix + key, value);
          else next.delete(prefix + key);
        }
      });
    },
    [change, prefix],
  );

  // The box answers at once; the address, and so the request, a moment later.
  const [search, setSearch] = useState(saved);
  const typed = useDebouncedValue(search);
  const known = useRef(saved);

  // Only when the typing stops, never because the address changed: that would
  // put a search back that a tab just dropped.
  const latest = useRef(write);
  useEffect(() => {
    latest.current = write;
  }, [write]);
  useEffect(() => {
    if (typed === known.current) return;
    known.current = typed;
    latest.current({ q: typed, page: null });
  }, [typed]);

  // The address changed by itself: Back, or the same page opened from the menu.
  useEffect(() => {
    if (saved === known.current) return;
    known.current = saved;
    setSearch(saved);
  }, [saved]);

  const setPage = useCallback((to: number) => write({ page: to > 1 ? String(to) : null }), [write]);

  const toggleOrdering = (field: string) => {
    const to = ordering === field ? `-${field}` : field;
    write({ sort: to === initialOrdering ? null : to, page: null });
  };

  const params = useMemo(
    () => ({
      page,
      page_size: PAGE_SIZE,
      ...(saved ? { search: saved } : {}),
      ...(ordering ? { ordering } : {}),
    }),
    [page, saved, ordering],
  );

  return { page, setPage, pageSize: PAGE_SIZE, search, setSearch, ordering, toggleOrdering, params };
}
