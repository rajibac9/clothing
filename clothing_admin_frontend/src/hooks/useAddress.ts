import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/** What this tick has written so far. React Router does not queue: without
 * this, "clear all filters" (four writes at once) would only clear the last. */
let pending: { from: string; next: URLSearchParams } | null = null;

/** The address after `?`, and one way to change it. Never adds a step to Back. */
export function useAddress(): [URLSearchParams, (change: (params: URLSearchParams) => void) => void] {
  const [params, setParams] = useSearchParams();

  const change = useCallback(
    (apply: (params: URLSearchParams) => void) => {
      const from = params.toString();
      const next = new URLSearchParams(pending?.from === from ? pending.next : params);
      apply(next);
      pending = { from, next };
      queueMicrotask(() => {
        pending = null;
      });
      setParams(next, { replace: true, preventScrollReset: true });
    },
    [params, setParams],
  );

  return [params, change];
}
