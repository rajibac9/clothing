"use client";

/**
 * Brings one rail of the Rack to life (ADR 0022). Everything it does is in
 * run-rail.js, fetched once the page is up, so the rail's motion never delays
 * the clothes or the buy controls (ADR 0027). Until then, and without
 * JavaScript, the server's rail stands as it is and every garment is a link.
 */

import { useEffect, useRef, useState } from "react";

export function RackEngine() {
  const [said, setSaid] = useState("");
  const anchor = useRef(/** @type {HTMLParagraphElement | null} */ (null));

  useEffect(() => {
    const root = /** @type {HTMLElement | null | undefined} */ (anchor.current?.closest("[data-rack]"));
    if (!root) return;
    let live = true;
    /** @type {(() => void) | undefined} */
    let stop;
    import("./run-rail.js").then(
      ({ runRail }) => {
        if (live) stop = runRail(root, setSaid);
      },
      () => {}, // offline: the rail is still there, standing still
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
