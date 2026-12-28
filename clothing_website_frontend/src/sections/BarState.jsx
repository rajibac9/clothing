"use client";

/**
 * What the bar knows only in the browser (ADR 0027): which page this is
 * (`aria-current`, and `data-inner` away from the home, where the bar stays in
 * reach), and that the Shop menu closes once a kind is chosen. Draws nothing;
 * without JavaScript the bar is plain links and a native popover.
 */

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export function BarState() {
  const path = usePathname();
  useEffect(() => {
    const bar = /** @type {HTMLElement | null} */ (document.querySelector("[data-bar]"));
    if (!bar) return;
    const { pathname } = window.location; // usePathname can carry the store's own route (ADR 0010)
    bar.toggleAttribute("data-inner", pathname !== "/" && pathname !== "/rack");
    bar.querySelectorAll("a").forEach((a) => {
      if (a.pathname === pathname && !a.hash) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    const menu = /** @type {HTMLElement | null} */ (bar.querySelector("[popover]"));
    if (!menu?.hidePopover) return;
    menu.hidePopover();
    const chosen = (/** @type {MouseEvent} */ e) => {
      if (/** @type {Element} */ (e.target).closest("a")) menu.hidePopover();
    };
    // it hangs from the bar, wherever the page is scrolled to
    const open = () => menu.style.setProperty("--from", `${Math.max(0, bar.getBoundingClientRect().bottom)}px`);
    menu.addEventListener("click", chosen);
    menu.addEventListener("beforetoggle", open);
    return () => {
      menu.removeEventListener("click", chosen);
      menu.removeEventListener("beforetoggle", open);
    };
  }, [path]);
  return null;
}
