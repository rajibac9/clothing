"use client";

/** In a row of links longer than the screen, the one you are at is in view when you arrive. Draws nothing you see. */

import { useEffect, useRef } from "react";

export function HereInView() {
  const at = useRef(/** @type {HTMLSpanElement | null} */ (null));
  useEffect(() => {
    const nav = at.current?.closest("nav");
    const here = /** @type {HTMLElement | null | undefined} */ (nav?.querySelector("[aria-current]"));
    const row = nav?.querySelector("ul");
    if (here && row) row.scrollLeft += here.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - here.offsetWidth) / 2;
  }, []);
  return <span ref={at} hidden />;
}
