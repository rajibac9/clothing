"use client";

/**
 * Brings the line of people to life (ADR 0042). Everything it does is in
 * run-looks.js, fetched once the page is up. Until then, and without
 * JavaScript, they stand there in CSS 3D and every one is a link.
 */

import { useEffect, useRef, useState } from "react";

export function LooksEngine() {
  const [said, setSaid] = useState("");
  const anchor = useRef(/** @type {HTMLParagraphElement | null} */ (null));

  useEffect(() => {
    const root = /** @type {HTMLElement | null | undefined} */ (anchor.current?.closest("[data-looks]"));
    if (!root) return;
    let live = true;
    /** @type {(() => void) | undefined} */
    let stop;
    import("./run-looks.js").then(
      (m) => {
        if (live) stop = m.runLooks(root, setSaid);
      },
      () => {}, // offline: they still stand there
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
