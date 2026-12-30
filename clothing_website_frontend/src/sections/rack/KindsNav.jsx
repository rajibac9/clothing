"use client";

/**
 * The kinds of clothes, always within reach on the Rack's home (ADR 0026): it
 * stays at the top as you walk, marks the rail you are at, and carries the bag
 * once the shop's own bar has scrolled away. Without JavaScript they are links to
 * each kind's own page (ADR 0043).
 */

import { useEffect, useRef } from "react";
import { BagCount } from "@/features/bag/BagCount.jsx";
import { Mark } from "@/ui/Mark.jsx";
import { kindHref } from "./departments.js";
import styles from "./RackHome.module.css";

/** @param {{ name: string, mark?: string | null, kinds: { id: string, name: string, path?: string }[] }} props name and mark = the shop's, which it carries too */
export function KindsNav({ name, mark, kinds }) {
  const nav = useRef(/** @type {HTMLElement | null} */ (null));

  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const row = /** @type {HTMLElement} */ (el.querySelector("[data-row]"));
    const links = new Map([...row.querySelectorAll("a")].map((a) => [a.dataset.rail, /** @type {HTMLElement} */ (a)]));
    /** @type {HTMLElement | null} */
    let now = null;
    // the rail crossing the middle of the window is the one you are at
    const spy = new IntersectionObserver(
      (entries) => {
        const at = entries.find((e) => e.isIntersecting);
        const left = entries.some((e) => links.get(e.target.id) === now); // past the last rail you are at none
        const next = at ? (links.get(at.target.id) ?? null) : left ? null : now;
        if (next === now) return;
        now?.removeAttribute("aria-current");
        now = next;
        if (!next) return;
        next.setAttribute("aria-current", "true");
        row.scrollTo({ left: next.offsetLeft - (row.clientWidth - next.offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      },
      { rootMargin: "-50% 0px -49% 0px" },
    );
    links.forEach((_, id) => {
      const rail = document.getElementById(id ?? "");
      if (rail) spy.observe(rail);
    });
    const stuck = new IntersectionObserver(([e]) => el.toggleAttribute("data-stuck", e.intersectionRatio < 1), { threshold: [1], rootMargin: "-1px 0px 99999px 0px" }); // still below the fold is not stuck
    stuck.observe(el);
    return () => {
      spy.disconnect();
      stuck.disconnect();
      now?.removeAttribute("aria-current");
    };
  }, []);

  return (
    <nav ref={nav} id="rails" className={styles.tabs} aria-label="Kinds of clothes">
      <a href="#main" className={styles.brand}>
        <Mark path={mark} className={styles.mark} />
        {name}
        <span className="visually-hidden">, back to the top</span>
      </a>
      <div className={styles.row} data-row>
        {kinds.map((d) => (
          <a key={d.id} href={kindHref(d)} data-rail={d.id} className={styles.tab}>
            {d.name}
          </a>
        ))}
      </div>
      <BagCount className={styles.carried} labelClassName="visually-hidden" badgeClassName={styles.count} />
    </nav>
  );
}
