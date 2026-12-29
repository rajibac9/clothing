"use client";

/**
 * Brings the closet to life (ADR 0041). Everything it does is in run-closet.js,
 * fetched once the page is up. Until then, and without JavaScript, the doors
 * open by CSS alone and every garment is a link.
 */

import { useEffect, useRef, useState } from "react";

export function ClosetEngine() {
  const [said, setSaid] = useState("");
  const anchor = useRef(/** @type {HTMLParagraphElement | null} */ (null));

  useEffect(() => {
    const root = /** @type {HTMLElement | null | undefined} */ (anchor.current?.closest("[data-closet]"));
    if (!root) return;
    let live = true;
    /** @type {(() => void) | undefined} */
    let stop;
    import("./run-closet.js").then(
      (m) => {
        if (live) stop = m.runCloset(root, setSaid);
      },
      () => {}, // offline: the closet still stands open
    );
    return () => {
      live = false;
      stop?.();
    };
  }, []);

  return (
    <p ref={anchor} className="visually-hidden" aria-live="polite">
      {said}
    </p>
  );
}
