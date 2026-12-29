import { useQueryClient, type Query } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";

import { ApiError } from "@/api/client";

const unanswered = (q: Query) => q.getObserversCount() > 0 && q.state.data === undefined;
const failed = (q: Query) => unanswered(q) && q.state.status === "error";
/** Asked, or waiting to ask. A query that is switched off is neither. */
const waiting = (q: Query) => unanswered(q) && q.state.status === "pending" && q.state.fetchStatus !== "idle";

/** What can change the answer. The others are also said while a page is being drawn, and React minds that. */
const NEWS = ["updated", "removed", "observerAdded", "observerRemoved"];

export interface QueryTrouble {
  /** What the server said to each question on this page that got no answer; 0 when it could not be reached. */
  failed: number[];
  waiting: boolean;
  retry: () => void;
}

/**
 * What the page on the screen asked and does not know. "No orders yet" may only
 * be said once the server has said it, so whatever says such a thing looks here.
 */
export function useQueryTrouble(): QueryTrouble {
  const client = useQueryClient();
  const cache = client.getQueryCache();

  // A string, because it is compared to decide whether to draw again.
  const seen = useSyncExternalStore(
    useCallback((changed) => cache.subscribe((event) => NEWS.includes(event.type) && changed()), [cache]),
    () => {
      const all = cache.getAll();
      const codes = all.filter(failed).map((q) => (q.state.error instanceof ApiError ? q.state.error.status : 0));
      return `${codes.sort().join(",")}|${all.some(waiting) ? 1 : 0}`;
    },
  );
  const [codes, wait] = seen.split("|");

  return {
    failed: codes ? codes.split(",").map(Number) : [],
    waiting: wait === "1",
    retry: useCallback(() => void client.refetchQueries({ predicate: failed }), [client]),
  };
}
