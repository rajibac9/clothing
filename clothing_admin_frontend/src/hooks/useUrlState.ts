import { useCallback } from "react";
import { useAddress } from "./useAddress";

/** What a list keeps in the address. A tab or filter that changes the list drops them. */
const LIST_KEYS = ["page", "q", "sort"];

/**
 * `useState` for a tab or a filter, kept in the address: Back, reload and a
 * shared link all land on the same list. The default is never written.
 *
 * `resets: "page"` is for a filter (stay on this search, go to page 1),
 * `resets: "list"` for a tab (a different list altogether).
 */
export function useUrlState(key: string, initial = "", resets: "page" | "list" = "page"): [string, (value: string) => void] {
  const [params, change] = useAddress();

  const set = useCallback(
    (value: string) => {
      change((next) => {
        for (const k of resets === "list" ? LIST_KEYS : ["page"]) next.delete(k);
        if (value === initial) next.delete(key);
        else next.set(key, value);
      });
    },
    [change, key, initial, resets],
  );

  return [params.get(key) ?? initial, set];
}
