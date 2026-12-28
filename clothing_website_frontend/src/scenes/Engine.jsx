"use client";

/**
 * The walk's only client island (≈ 1 KB). Plates already move without it
 * (CSS timelines); it adds what CSS cannot: the engine store, a polite
 * aria-live line on each station ("On the door: …"), eager loading of the
 * next block's images and of blocks with a longer `data-lead` (BIBLE §7
 * steps 6–7; Save-Data or 2G: the next block only, step 9), and the
 * `data-on` / `data-open` hooks the reduced-motion cross-fades use.
 */

import { useEffect, useState } from "react";
import { warmBlocks } from "./engine/progress.js";
import { startWalk } from "./engine/scroll.js";
import { setEngineState } from "./engine/store.js";

export function Engine() {
  const [said, setSaid] = useState("");

  useEffect(() => {
    const root = document.querySelector("[data-walk]");
    if (!root) return;
    const html = document.documentElement;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setEngineState({ reduced: motion.matches });
    sync();
    motion.addEventListener("change", sync);
    setEngineState({
      tier: "t0",
      shop: html.dataset.shop === "open" || html.dataset.shop === "closed" ? html.dataset.shop : null,
      sky: /** @type {any} */ (html.dataset.sky ?? null),
    });
    html.dataset.engine = "t0";

    const conn = /** @type {{ saveData?: boolean, effectiveType?: string } | undefined} */ (/** @type {any} */ (navigator).connection);
    const saveData = Boolean(conn?.saveData) || /(^|-)2g$/.test(conn?.effectiveType ?? "");
    if (saveData) html.dataset.saveData = "";

    const stop = startWalk(root, (block, i, blocks) => {
      if (block?.dataset.announce) setSaid(block.dataset.announce);
      for (const j of warmBlocks(i, blocks.map((b) => Number(b.dataset.lead) || 1), saveData)) {
        blocks[j].querySelectorAll("img[loading='lazy']").forEach((img) => {
          /** @type {HTMLImageElement} */ (img).loading = "eager";
        });
      }
    });
    return () => {
      stop();
      motion.removeEventListener("change", sync);
      delete html.dataset.engine;
      delete html.dataset.saveData;
    };
  }, []);

  return (
    <p className="visually-hidden" aria-live="polite" data-walk-live>
      {said}
    </p>
  );
}
