"use client";

/**
 * Addresses without a "#" (ADR 0043). A link to a place on this page scrolls there and
 * leaves the address as it is; a link to a kind of clothes (`data-rail`) does the same
 * where that rail is on the page, and opens the kind's own page anywhere else. An old
 * address that still carries a "#" is tidied on arrival. Draws nothing; without
 * JavaScript every one of them is an ordinary link.
 */

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * A place on the page in front of you. Pages you left are kept, hidden, with the same ids.
 * @param {string | undefined} id
 */
const placeCalled = (id) => (id ? ([...document.querySelectorAll(`[id="${CSS.escape(id)}"]`)].find((el) => el.getClientRects().length > 0) ?? null) : null);

/** @param {Element} el @param {boolean} smooth along the page, or straight there */
function goTo(el, smooth) {
  if (el.id === "main") window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
  else el.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
  // the keyboard goes along
  const at = /** @type {HTMLElement} */ (el);
  if (!at.matches("a, button, input, select, textarea, [tabindex]")) at.tabIndex = -1;
  at.focus({ preventScroll: true });
}

export function CleanLinks() {
  const path = usePathname();

  useEffect(() => {
    const tidy = () => {
      const { hash, pathname, search } = window.location;
      if (!hash) return;
      placeCalled(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start", behavior: "instant" });
      window.history.replaceState(window.history.state, "", pathname + search);
    };
    tidy();
    window.addEventListener("hashchange", tidy);
    return () => window.removeEventListener("hashchange", tidy);
  }, [path]);

  useEffect(() => {
    /** @param {MouseEvent} e */
    const click = (e) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = /** @type {HTMLAnchorElement | null} */ (/** @type {Element} */ (e.target).closest?.("a[href]"));
      if (!a || a.target) return;
      const here = a.origin === location.origin && a.pathname === location.pathname && a.hash.length > 1;
      const el = placeCalled(a.dataset.rail ?? (here ? decodeURIComponent(a.hash.slice(1)) : undefined));
      if (!el) return;
      e.preventDefault(); // before the router, which leaves a prevented click alone
      goTo(el, (a.dataset.rail !== undefined || el.id === "main") && !matchMedia("(prefers-reduced-motion: reduce)").matches);
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, []);

  return null;
}
