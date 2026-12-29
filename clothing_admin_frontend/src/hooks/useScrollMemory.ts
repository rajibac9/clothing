import { useLayoutEffect, useRef, type RefObject } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const places = new Map<string, number>();

/** A new page starts at the top; going back returns to where the list was. */
export function useScrollMemory(main: RefObject<HTMLElement | null>, ready: boolean) {
  const { key, pathname } = useLocation();
  const how = useNavigationType();
  // A search or filter changes the key without leaving the page.
  const here = useRef(key);
  useLayoutEffect(() => {
    here.current = key;
  });

  useLayoutEffect(() => {
    const box = main.current;
    if (!box) return;
    const target = how === "POP" ? (places.get(key) ?? 0) : 0;
    box.scrollTop = target;

    // The list may still be loading: hold the place while it grows, for a moment.
    let watch: ResizeObserver | undefined;
    if (target && box.firstElementChild && typeof ResizeObserver !== "undefined") {
      watch = new ResizeObserver(() => {
        box.scrollTop = target;
        if (box.scrollTop === target) watch?.disconnect();
      });
      watch.observe(box.firstElementChild);
    }
    const stop = window.setTimeout(() => watch?.disconnect(), 3000);
    const save = () => places.set(here.current, box.scrollTop);
    const giveUp = () => watch?.disconnect();
    box.addEventListener("scroll", save, { passive: true });
    box.addEventListener("wheel", giveUp, { passive: true });
    return () => {
      window.clearTimeout(stop);
      watch?.disconnect();
      box.removeEventListener("scroll", save);
      box.removeEventListener("wheel", giveUp);
    };
    // A filter changes the address, not the page: no jump for that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, main, ready]);
}
