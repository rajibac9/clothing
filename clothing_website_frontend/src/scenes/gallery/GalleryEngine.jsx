"use client";

/**
 * The Gallery's client island (ADR 0019). The server renders a complete,
 * shoppable page (hero, one bay per piece with its <img> and dock, outro);
 * this island upgrades it to the 3D walk when it can:
 *
 * - no WebGL, Save-Data / 2G, or three fails to load → the page stays as it
 *   is (stacked, fully shoppable; law 8);
 * - otherwise it lazy-loads the room (three.js, its own chunk), marks the
 *   walk `data-live`, and on every scroll frame: moves the camera, renders,
 *   pins each print <img> onto its frame (pin.js), shows the active bay's
 *   label, and says the bay out loud (aria-live);
 * - reduced motion: the camera cuts between framings instead of travelling;
 * - a bay with a film (<video data-clip>): loaded once the bay before it is
 *   held, played once each time its bay is held (5 s, so no pause control
 *   is needed, WCAG 2.2.2), faded in over its identical still and back out
 *   when it ends on that still. Reduced motion never loads or plays it.
 *
 * Going live keeps your place: if a bay of the stacked / T0 page was on
 * screen, the walk opens held on that bay.
 *
 * Renders only when the scroll moves (no idle GPU work). Disposes on unmount.
 *
 * Timing marks for the real-phone check (reports/device/PHONE_CHECK.md, P2),
 * read in remote DevTools: `gallery:live` (first room frame),
 * `gallery:arrive:<bay>` (a bay is held), `gallery:film:<bay>` (its film is
 * really playing) and the measure `gallery:film-start:<bay>` between the two.
 */

import { useEffect, useState } from "react";
import { archWindow, facingLimit, frameAspects, holdMid, isPhone, sample, units } from "./path.js";
import { pinTransform } from "./pin.js";

/** Can this device draw WebGL at all? */
function webglOk() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** T2 = full (shadows 4096, AA, DPR ≤ 2); T1 = reduced, for small or busy devices. */
function pickTier() {
  const nav = /** @type {any} */ (navigator);
  const small = (nav.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4;
  const coarse = matchMedia("(pointer: coarse)").matches;
  return small || coarse ? "t1" : "t2";
}

/**
 * A User Timing mark (no-op where the API is missing).
 * @param {string} name
 */
function mark(name) {
  try {
    performance.mark(name);
  } catch {
    /* timing is diagnostic only */
  }
}

const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function GalleryEngine() {
  const [said, setSaid] = useState("");

  useEffect(() => {
    const found = /** @type {HTMLElement | null} */ (document.querySelector("[data-gallery]"));
    const canvasHost = /** @type {HTMLElement | null} */ (found?.querySelector("[data-canvas]"));
    if (!found || !canvasHost) return;
    const root = found;
    const host = canvasHost;
    const conn = /** @type {{ saveData?: boolean, effectiveType?: string } | undefined} */ (/** @type {any} */ (navigator).connection);
    if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "")) return;
    if (!webglOk()) return;

    const bays = /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-bay]")]);
    const prints = bays.map((b) => /** @type {HTMLElement} */ (b.querySelector("[data-print]")));
    const aspects = bays.map((b) => Number(b.dataset.aspect) || 2 / 3);
    // the room's frames take each print's shape for this screen: on a phone a
    // wide photo's print is cropped (phonePrint), so its frame is narrower
    const phoneNow = () => isPhone({ w: window.innerWidth, h: window.innerHeight });
    let phone = phoneNow();
    let limits = frameAspects(aspects, phone).map(facingLimit);
    const names = bays.map((b) => b.dataset.name ?? "");
    const clips = bays.map((b) => /** @type {HTMLVideoElement | null} */ (b.querySelector("video[data-clip]")));
    /** @type {(() => void)[]} */
    const unhook = [];
    clips.forEach((v, i) => {
      if (!v) return;
      const on = () => {
        v.setAttribute("data-playing", "");
        mark(`gallery:film:${i}`);
        try {
          performance.measure(`gallery:film-start:${i}`, `gallery:arrive:${i}`, `gallery:film:${i}`);
        } catch {
          /* no arrival mark (e.g. cleared): skip the measure */
        }
      };
      const off = () => v.removeAttribute("data-playing");
      v.addEventListener("playing", on);
      v.addEventListener("ended", off);
      unhook.push(() => {
        v.removeEventListener("playing", on);
        v.removeEventListener("ended", off);
      });
    });

    /**
     * Load the held bay's film and the next one's; play the held one from the
     * start; stop and rewind the rest.
     * @param {number} held
     */
    function films(held) {
      clips.forEach((v, i) => {
        if (!v) return;
        if (!reduced && (i === held || i === held + 1) && !v.getAttribute("src")) {
          v.preload = "auto";
          v.src = /** @type {string} */ (v.dataset.clip);
        }
        if (i === held && !reduced) {
          v.currentTime = 0;
          v.play().catch(() => v.removeAttribute("data-playing"));
        } else {
          if (!v.paused) v.pause();
          v.removeAttribute("data-playing");
          if (v.currentTime > 0) v.currentTime = 0; // a finished film starts over next time
        }
      });
    }
    const layer = /** @type {HTMLElement | null} */ (root.querySelector("[data-room]"));
    const total = units(bays.length);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motion.matches;
    const onMotion = () => {
      reduced = motion.matches;
      kick();
    };

    let disposed = false;
    /** @type {import("./room.js").Room | null} */
    let room = null;
    let raf = 0;
    let cur = -1;
    let active = -2;
    let marked = false;
    /** @type {{ w: number, h: number }[]} */
    let base = [];

    const target = () => {
      const vh = host.clientHeight || window.innerHeight;
      return Math.min(total, Math.max(0, -root.getBoundingClientRect().top / vh));
    };

    function frame() {
      raf = 0;
      if (!room) return;
      const goal = target();
      cur = reduced || cur < 0 ? goal : cur + (goal - cur) * 0.14;
      if (Math.abs(goal - cur) < 0.0005) cur = goal;

      const view = room.size();
      const st = sample(cur, { aspects, view, reduced });
      room.look(st.view.pos, st.view.target);
      room.render();
      if (!marked) {
        marked = true;
        mark("gallery:live");
      }

      prints.forEach((el, i) => {
        const c = room?.corners(i);
        // fade a print out before the camera sees it so side-on that the
        // niche's jamb would have to cover it (the DOM is always on top)
        const show = c ? smooth(limits[i], limits[i] + 0.03, c.facing) : 0;
        if (!c || show <= 0.001) {
          el.style.visibility = "hidden";
          return;
        }
        el.style.visibility = "visible";
        el.style.opacity = show >= 0.999 ? "" : String(show);
        el.style.transform = pinTransform(base[i].w, base[i].h, c.quad);
      });

      if (layer) {
        const a = archWindow(view, st.open, st.close);
        const px = (/** @type {number} */ n) => `${Math.round(n * 10) / 10}px`;
        layer.style.clipPath = `inset(${px(a.t)} ${px(a.r)} ${px(a.b)} ${px(a.l)} round ${px(a.round)} ${px(a.round)} 0 0)`;
      }
      root.style.setProperty("--hero", String(st.hero));
      root.style.setProperty("--outro", String(st.outro));
      root.style.setProperty("--progress", String(cur / total));
      root.toggleAttribute("data-past", st.hero <= 0);
      root.toggleAttribute("data-end", st.outro > 0.02);
      if (st.active !== active) {
        active = st.active;
        bays.forEach((b, i) => b.toggleAttribute("data-on", i === active));
        if (active >= 0) mark(`gallery:arrive:${active}`);
        films(active);
        if (active >= 0) {
          setSaid(`No. ${active + 1} of ${bays.length}: ${names[active]}`);
        }
      }
      if (cur !== goal) raf = requestAnimationFrame(frame);
    }

    function kick() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    function measure() {
      if (room && phoneNow() !== phone) build(); // turned across the phone / desktop line: new frames
      room?.resize();
      base = prints.map((el) => ({ w: el.offsetWidth || 1, h: el.offsetHeight || 1 }));
      kick();
    }

    // keyboard: focusing a print walks to its bay (its label shows via :focus-within)
    /** @param {FocusEvent} e */
    function onFocus(e) {
      const bay = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("[data-bay]"));
      if (!bay || !root) return;
      const i = bays.indexOf(bay);
      if (i < 0 || i === active) return;
      const vh = host?.clientHeight || window.innerHeight;
      const top = root.getBoundingClientRect().top + window.scrollY + holdMid(i) * vh;
      window.scrollTo({ top, behavior: "instant" });
      cur = -1; // jump, don't glide
    }

    /** The bay across the middle of the screen on the stacked / T0 page, or -1. */
    function bayInView() {
      const mid = window.innerHeight / 2;
      return bays.findIndex((b) => {
        const r = b.getBoundingClientRect();
        return r.top <= mid && r.bottom > mid;
      });
    }

    const ro = new ResizeObserver(measure);
    /** @type {typeof import("./room.js") | null} */
    let mod = null;
    /** (Re)build the room with frames for the current screen. */
    function build() {
      if (!mod) return;
      const old = room;
      room = null;
      old?.dispose(); // its forced context loss must not end the walk (see below)
      phone = phoneNow();
      const frames = frameAspects(aspects, phone);
      limits = frames.map(facingLimit);
      room = mod.createRoom(host, { aspects: frames, tokens: mod.readTokens(), tier: pickTier() });
      room?.renderer.domElement.addEventListener("webglcontextlost", (/** @type {Event} */ e) => {
        if (e.target === room?.renderer.domElement) delete root.dataset.live; // the live canvas died: stay T0
      });
      cur = -1;
      active = -2;
    }
    import("./room.js")
      .then((m) => {
        if (disposed) return;
        mod = m;
        build();
        if (!room) return;
        const at = bayInView();
        root.dataset.live = "";
        document.documentElement.dataset.engine = "gallery";
        if (at >= 0) {
          const vh = host.clientHeight || window.innerHeight;
          const top = root.getBoundingClientRect().top + window.scrollY + holdMid(at) * vh;
          window.scrollTo({ top, behavior: "instant" });
        }
        measure();
        ro.observe(host);
        window.addEventListener("scroll", kick, { passive: true });
        motion.addEventListener("change", onMotion);
        root.addEventListener("focusin", onFocus);
        requestAnimationFrame(() => root.setAttribute("data-ready", ""));
      })
      .catch(() => {
        /* stay stacked: the page is already complete */
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", kick);
      motion.removeEventListener("change", onMotion);
      root.removeEventListener("focusin", onFocus);
      room?.dispose();
      room = null;
      delete root.dataset.live;
      root.removeAttribute("data-ready");
      root.removeAttribute("data-past");
      root.removeAttribute("data-end");
      delete document.documentElement.dataset.engine;
      for (const el of prints) el.removeAttribute("style");
      for (const off of unhook) off();
      for (const v of clips) {
        if (!v) continue;
        v.pause();
        v.removeAttribute("data-playing");
        v.removeAttribute("src");
        v.load(); // drop the buffered film
      }
      layer?.style.removeProperty("clip-path");
    };
  }, []);

  return (
    <p className="visually-hidden" aria-live="polite">
      {said}
    </p>
  );
}
