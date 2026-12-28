"use client";

/**
 * Brings one rail of the Rack, one turning table (ADR 0030) or the shoe wheel
 * (ADR 0031) to life. Everything it does is in run-rail.js, table/run-table.js or orbit/run-orbit.js,
 * fetched once the page is up, so the motion never delays
 * the clothes or the buy controls (ADR 0027). Until then, and without
 * JavaScript, the server's rail stands as it is and every garment is a link.
 */

import { useEffect, useRef, useState } from "react";

const STAGES = {
  rail: { root: "[data-rack]", load: () => import("./run-rail.js").then((m) => m.runRail) },
  table: { root: "[data-table]", load: () => import("../table/run-table.js").then((m) => m.runTable) },
  orbit: { root: "[data-orbit]", load: () => import("../orbit/run-orbit.js").then((m) => m.runOrbit) },
};

/** @param {{ stage?: keyof typeof STAGES }} props */
export function RackEngine({ stage = "rail" }) {
  const [said, setSaid] = useState("");
  const anchor = useRef(/** @type {HTMLParagraphElement | null} */ (null));

  useEffect(() => {
    const root = /** @type {HTMLElement | null | undefined} */ (anchor.current?.closest(STAGES[stage].root));
    if (!root) return;
    let live = true;
    /** @type {(() => void) | undefined} */
    let stop;
    STAGES[stage].load().then(
      (run) => {
        if (live) stop = run(root, setSaid);
      },
      () => {}, // offline: the rail is still there, standing still
    );
    return () => {
      live = false;
      stop?.();
    };
  }, [stage]);

  return (
    <p ref={anchor} className="visually-hidden" aria-live="polite">
      {said}
    </p>
  );
}
