"use client";

/**
 * The Studio's client island (ADR 0021). The page is complete and shoppable
 * without it. It adds:
 * - reveals: [data-reveal] elements rise in as they enter the screen;
 * - tilt: [data-tilt] cards lean towards the pointer (fine pointers only);
 * - the 3D world (three.js, lazy chunk) behind the page, unless Save-Data,
 *   2G, no WebGL or a failed load. Reduced motion: no idle animation, the
 *   world only redraws when the page scrolls.
 * The loop pauses when the tab is hidden. Everything is disposed on unmount.
 */

import { useEffect } from "react";

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function StudioEngine() {
  useEffect(() => {
    const root = /** @type {HTMLElement | null} */ (document.querySelector("[data-studio]"));
    const host = /** @type {HTMLElement | null} */ (root?.querySelector("[data-studio-canvas]"));
    if (!root || !host) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(pointer: fine)");
    root.dataset.js = "";

    // reveals
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) {
          /** @type {HTMLElement} */ (e.target).dataset.in = "";
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    root.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));

    // tilt
    /** @param {PointerEvent} e */
    const onTilt = (e) => {
      if (!fine.matches || motion.matches) return;
      const card = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest?.("[data-tilt]"));
      root.querySelectorAll("[data-tilting]").forEach((el) => {
        if (el !== card) {
          el.removeAttribute("data-tilting");
          /** @type {HTMLElement} */ (el).style.removeProperty("--rx");
          /** @type {HTMLElement} */ (el).style.removeProperty("--ry");
        }
      });
      if (!card) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.setAttribute("data-tilting", "");
      card.style.setProperty("--rx", `${(-y * 9).toFixed(2)}deg`);
      card.style.setProperty("--ry", `${(x * 11).toFixed(2)}deg`);
    };
    root.addEventListener("pointermove", onTilt);

    // the 3D world
    const conn = /** @type {{ saveData?: boolean, effectiveType?: string } | undefined} */ (/** @type {any} */ (navigator).connection);
    const skip3d = conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "") || !webglOk();
    let disposed = false;
    /** @type {import("./world.js").World | null} */
    let world = null;
    let raf = 0;
    const t0 = performance.now();

    const loop = () => {
      raf = 0;
      if (!world || document.hidden) return;
      const settling = world.frame((performance.now() - t0) / 1000, { reduced: motion.matches });
      if (!motion.matches || settling) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };
    /** @param {PointerEvent} e */
    const onPoint = (e) => {
      world?.point((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    };
    const ro = new ResizeObserver(() => {
      world?.layout();
      kick();
    });

    if (!skip3d) {
      import("./world.js")
        .then(({ createWorld, readTokens }) => {
          if (disposed) return;
          const lite = !fine.matches || (navigator.hardwareConcurrency ?? 8) <= 4;
          world = createWorld(host, root, { tokens: readTokens(), lite });
          if (!world) return;
          ro.observe(root);
          window.addEventListener("scroll", kick, { passive: true });
          window.addEventListener("pointermove", onPoint, { passive: true });
          document.addEventListener("visibilitychange", kick);
          motion.addEventListener("change", kick);
          root.dataset.live = "";
          kick();
        })
        .catch(() => {
          /* the page stands on its own */
        });
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      root.removeEventListener("pointermove", onTilt);
      window.removeEventListener("scroll", kick);
      window.removeEventListener("pointermove", onPoint);
      document.removeEventListener("visibilitychange", kick);
      motion.removeEventListener("change", kick);
      world?.dispose();
      world = null;
      delete root.dataset.live;
      delete root.dataset.js;
    };
  }, []);

  return null;
}
