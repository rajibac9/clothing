"use client";

/**
 * How many are left, when there are few: the shop's stock this minute, never made up (ADR 0044).
 * Until it is known, and when there is plenty, only the sizes.
 */

import { useEffect, useState } from "react";
import { liveStock } from "./stock.js";

/** As few as this is worth saying. */
const FEW = 5;

/** @param {{ slug: string, sizes: string[], named: Record<string, string> }} props named = the size of each variant, by its id */
export function LeftNow({ slug, sizes, named }) {
  const [few, setFew] = useState("");
  useEffect(() => {
    let live = true;
    liveStock(slug).then((variants) => {
      if (!live || !variants) return;
      const all = Object.entries(variants);
      const left = all.reduce((n, [, v]) => n + v.available, 0);
      const low = all.find(([id, v]) => v.status === "low_stock" && named[id]);
      setFew(!left ? "sold out right now" : left <= FEW ? `only ${left} left` : low ? `only ${low[1].available} left in ${named[low[0]]}` : "");
    });
    return () => {
      live = false;
    };
  }, [slug, named]);
  const range = sizes.length > 1 ? `Sizes ${sizes[0]}–${sizes[sizes.length - 1]}` : sizes[0] ? `Size ${sizes[0]}` : null;
  return [range, few].filter(Boolean).join(" · ");
}
