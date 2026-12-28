"use client";

/**
 * The bag link in the bar: an outline bag icon, the profile's word for the
 * bag ("Bag" / "Your bag") and a count badge. Before hydration (and without
 * JS) there is no badge. The accessible name always starts with the label.
 */

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { getBag, getServerBag, subscribe } from "./store.js";

/**
 * @param {{ label?: string, className?: string, labelClassName?: string, badgeClassName?: string }} props
 */
export function BagCount({ label = "Bag", className, labelClassName, badgeClassName }) {
  const bag = useSyncExternalStore(subscribe, getBag, getServerBag);
  const count = bag?.reduce((n, i) => n + i.quantity, 0) ?? null;
  return (
    <Link
      href="/bag"
      className={className}
      aria-label={count === null ? label : `${label} ${count} ${count === 1 ? "piece" : "pieces"}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M5 8h14l-1.2 12H6.2L5 8Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M9 8V6.5a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <span className={labelClassName}>{label}</span>
      {count === null ? null : " "}
      {count === null ? null : (
        <span className={badgeClassName} data-empty={count === 0 ? "" : undefined}>
          {count}
        </span>
      )}
    </Link>
  );
}
