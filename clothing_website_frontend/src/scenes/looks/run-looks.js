/**
 * The line of people, moving (ADR 0042). The next one walks up to you: by the
 * arrows, a sideways drag, a click, a key; or by themselves, each staying five seconds,
 * round after round, until you do one of those or press stop. The pointer leans you round them, scrolling brings you
 * nearer. The room's colour goes with them. When all is still nothing is drawn.
 *
 * Two drawings of one set of numbers (plan.js). The page's own CSS 3D is what you
 * click, always; when this device can, looks-gl.js draws the same line, with depth, over it.
 */

import { spring } from "../rack/path.js";
import { besideWords, dusk, ease, mix, placeOf, standAt, stride, } from "./plan.js";

/** From one person to the next: a walk, not a slide. */
const WALK = { k: 17, c: 2 * Math.sqrt(17) };
/** Leaning with the pointer, degrees each way; and how gently. */
const LEAN = { yaw: 5.5, nod: 1.6 };
const LEAN_SPRING = { k: 22, c: 2 * Math.sqrt(22) };
/** Your eye goes with them as they walk, degrees for a place a second. */
const SWING = 2.4;
/** Scrolling them out of view brings you this much nearer, metres. */
const NEARER = 0.7;
/** By themselves: how long each one stands in front of you, milliseconds (ADR 0043). */
const STAY = 5000;
/** And how long the walk up to you takes. */
const ARRIVE = 1300;

const PAUSE = "M9 6v12M15 6v12";
const PLAY = "M8 5.5v13l10.5-6.5Z";

const still = matchMedia("(prefers-reduced-motion: reduce)");

/**
 * @param {HTMLElement} root [data-looks]
 * @param {(words: string) => void} say
 * @returns {() => void} stop
 */
export function runLooks(root, say) {
  const $ = (/** @type {string} */ q) => /** @type {HTMLElement} */ (root.querySelector(q));
  const $$ = (/** @type {string} */ q) => /** @type {HTMLElement[]} */ ([...root.querySelectorAll(q)]);
  const canvas = document.createElement("canvas"); // ours to give up: a lost context never comes back to the same one
  /** What takes the room's colour: only these two, so the rest of the page isn't worked out again every frame. */
  const tinted = [root, .../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("[data-bar]"))];
  const scene = $("[data-scene]");
  const ruler = $("[data-metre]");
  const sunrise = $("[data-sunrise]");
  const pause = /** @type {HTMLButtonElement} */ ($("[data-pause]"));
  const items = $$("[data-look]");
  const tags = $$("[data-tag]");
  const n = items.length;
  const tones = items.map((el) => (el.dataset.colour?.match(/[\d.]+/g) ?? []).map((v) => Number(v) / 255));
  const on = new AbortController();
  const listen = { signal: on.signal };

  let live = true;
  let shown = "";
  /** A page you come back to is as you left it: whoever stood in front still does. */
  const start = Math.max(0, items.findIndex((el) => el.hasAttribute("data-on")));
  let front = start;
  let spread = 1;
  /** The words stand beside the line, not under it. */
  let beside = false;
  /** Where the line is and is going, in people; no end either way. */
  const at = { x: start, v: 0 };
  let to = start;
  const yaw = { x: 0, v: 0 };
  const nod = { x: 0, v: 0 };
  let leanTo = [0, 0];
  let near = 0;
  /** @type {Awaited<ReturnType<typeof import("./looks-gl.js").buildLooks>> | null} */
  let lit = null;
  let frame = 0;
  let before = 0;
  let seen = true;
  /** Somebody in the line has the keyboard's focus, whose ring is the page's own. */
  let focused = false;
  let stood = false;
  /** By themselves: whether they walk, and what brings the next once this one has stood here long enough. */
  let walking = false;
  let wait = 0;

  // -- one frame ---------------------------------------------------------------

  /** @param {number} now */
  function tick(now) {
    frame = 0;
    const dt = Math.min(0.034, (now - (before || now - 16)) / 1000);
    before = now;
    let rest = true;
    if (still.matches) {
      at.x = to;
      at.v = 0;
      yaw.x = nod.x = 0;
    } else {
      if (!drag) spring(at, to, WALK.k, WALK.c, dt);
      spring(yaw, leanTo[0], LEAN_SPRING.k, LEAN_SPRING.c, dt);
      spring(nod, leanTo[1], LEAN_SPRING.k, LEAN_SPRING.c, dt);
      if (Math.abs(at.x - to) < 0.0005 && Math.abs(at.v) < 0.003) {
        at.x = to;
        at.v = 0;
      } else rest = false;
      for (const [q, aim] of /** @type {const} */ ([[yaw, leanTo[0]], [nod, leanTo[1]]])) {
        if (Math.abs(q.x - aim) > 0.004 || Math.abs(q.v) > 0.02) rest = false;
        else Object.assign(q, { x: aim, v: 0 });
      }
    }
    show(rest);
    if (!rest) ask();
    else before = 0;
  }
  const ask = () => {
    if (!frame && live && seen) frame = requestAnimationFrame(tick);
  };

  /** @param {boolean} rest nothing moves any more */
  function show(rest) {
    const line = items.map((_, i) => {
      const d = placeOf(i, at.x, n);
      const p = standAt(d, n);
      return { ...p, x: p.x * spread, alpha: beside ? p.alpha * besideWords(d) : p.alpha, ...(still.matches ? { up: 0, roll: 0 } : stride(at.x, at.v, i)) };
    });
    // under the lit one the page's own only has to be right when you click: when they stand still
    const stands = !drag && at.x === to;
    const own = !lit || rest || focused || (stands && !stood);
    stood = stands;
    if (own) line.forEach((p, i) => {
      const s = items[i].style;
      s.setProperty("--x", (p.x / spread).toFixed(4));
      s.setProperty("--z", p.z.toFixed(4));
      s.setProperty("--aside", `${p.turn.toFixed(2)}deg`);
      s.setProperty("--up", p.up.toFixed(4));
      s.setProperty("--roll", `${p.roll.toFixed(2)}deg`);
      s.opacity = String(p.alpha);
      s.visibility = p.alpha > 0.01 ? "" : "hidden";
      s.zIndex = String(Math.round(100 + p.z * 10));
    });
    const step = still.matches ? 0 : near * NEARER;
    const turn = yaw.x + (still.matches ? 0 : at.v * SWING);
    if (own) {
      scene.style.setProperty("--yaw", `${turn.toFixed(3)}deg`);
      scene.style.setProperty("--nod", `${nod.x.toFixed(3)}deg`);
      scene.style.setProperty("--step", step.toFixed(4));
    }
    const k = Math.floor(at.x);
    const of = (/** @type {number} */ i) => tones[((i % n) + n) % n];
    const go = at.x - k;
    const tone = mix(of(k), of(k + 1), ease(go));
    const colour = `rgb(${tone.map((v) => (v * 255).toFixed(1)).join(" ")})`;
    if (colour !== shown) for (const el of tinted) el.style.setProperty("--tone", colour);
    shown = colour;
    if (!lit) {
      const { down, share } = dusk(still.matches ? 0 : go);
      sunrise.style.setProperty("--down", down.toFixed(4));
      sunrise.style.setProperty("--sun", `rgb(${mix(of(k), of(k + 1), share).map((v) => (v * 255).toFixed(1)).join(" ")})`);
    }
    lit?.draw({ line, yaw: turn, nod: nod.x, step, tone, from: of(k), next: of(k + 1), go });
  }

  // -- which one is in front -----------------------------------------------------

  /** @param {number} place in the endless line @param {boolean} [aloud] */
  function goTo(place, aloud = true) {
    to = place;
    stay();
    const i = ((Math.round(place) % n) + n) % n;
    if (i !== front) {
      front = i;
      items.forEach((el, k) => el.toggleAttribute("data-on", k === i));
      tags.forEach((el, k) => el.toggleAttribute("data-on", k === i));
      if (aloud) say(`${items[i].dataset.name}, ${i + 1} of ${n}`);
    }
    ask();
  }
  const step = (/** @type {number} */ by) => {
    byThemselves(false);
    goTo(Math.round(to) + by);
  };

  /** Let them walk up by themselves, or stop. @param {boolean} go */
  function byThemselves(go) {
    walking = go && !still.matches;
    pause.hidden = still.matches;
    pause.setAttribute("aria-label", walking ? "Stop the line" : "Let the line walk");
    pause.querySelector("path")?.setAttribute("d", walking ? PAUSE : PLAY);
    stay();
    ask();
  }

  /** This one stands here for a while; nothing is drawn meanwhile. */
  function stay() {
    clearTimeout(wait);
    if (!walking || !seen || document.hidden) return;
    wait = window.setTimeout(() => {
      if (root.querySelector("[data-tag]:hover")) return stay(); // about to be chosen: it doesn't walk away from under your pointer
      goTo(Math.round(to) + 1, false);
    }, STAY + (Math.abs(at.x - to) > 0.03 ? ARRIVE : 0));
  }
  pause.addEventListener("click", () => {
    const go = !walking;
    byThemselves(go);
    if (go) goTo(Math.round(to) + 1, false); // at once: you asked
  }, listen);

  $("[data-prev]").addEventListener("click", () => step(-1), listen);
  $("[data-next]").addEventListener("click", () => step(1), listen);
  items.forEach((el, i) => {
    el.addEventListener("click", (e) => {
      if (moved) return e.preventDefault(); // the end of a drag
      if (i === front) return; // the one in front is a link to what they wear
      e.preventDefault();
      step(placeOf(i, Math.round(to), n));
    }, listen);
    el.addEventListener("keydown", (e) => {
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!by) return;
      e.preventDefault();
      step(by);
      items[front].focus({ preventScroll: true });
    }, listen);
    // whoever has the keyboard's focus comes to the front
    el.addEventListener("focus", () => {
      if (el.matches(":focus-visible") && i !== front) step(placeOf(i, Math.round(to), n));
    }, listen);
  });
  root.addEventListener("focusout", () => (focused = false), listen);
  root.addEventListener("focusin", (e) => {
    focused = /** @type {HTMLElement} */ (e.target).matches("[data-look]:focus-visible");
    ask();
    if (/** @type {HTMLElement} */ (e.target).matches(":focus-visible") && e.target !== pause) byThemselves(false);
  }, listen);

  // -- a drag along the line --------------------------------------------------------

  /** @type {{ id: number, x: number, at: number, t: number, v: number } | null} */
  let drag = null;
  let moved = false;
  const reach = () => (root.clientWidth < 832 ? 170 : 320); // px of drag to the next person
  const stage = $("[data-stage3d]");
  stage.addEventListener("pointerdown", (e) => {
    moved = false;
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, at: at.x, t: e.timeStamp, v: 0 };
  }, listen);
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const by = (drag.x - e.clientX) / reach();
    if (!moved && Math.abs(by) * reach() < 6) return;
    if (!moved) {
      moved = true;
      byThemselves(false);
      root.toggleAttribute("data-dragging", true);
    }
    const x = drag.at + by;
    const dt = Math.max(1, e.timeStamp - drag.t) / 1000;
    drag.v = drag.v * 0.6 + ((x - at.x) / dt) * 0.4;
    drag.t = e.timeStamp;
    at.x = x;
    at.v = Math.max(-3, Math.min(3, drag.v)); // they step while you pull
    goTo(x, false);
  }, listen);
  const drop = (/** @type {PointerEvent} */ e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { v, at: from } = drag;
    drag = null;
    root.toggleAttribute("data-dragging", false);
    if (!moved) return;
    at.v = Math.max(-6, Math.min(6, v));
    const aim = Math.round(at.x + at.v * 0.16);
    goTo(Math.max(Math.round(from) - 2, Math.min(Math.round(from) + 2, aim)));
  };
  addEventListener("pointerup", drop, listen);
  addEventListener("pointercancel", drop, listen);
  stage.addEventListener("dragstart", (e) => e.preventDefault(), listen);

  // -- where you stand --------------------------------------------------------------

  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    root.addEventListener("pointermove", (e) => {
      if (still.matches) return;
      const box = root.getBoundingClientRect();
      leanTo = [((e.clientX - box.left) / box.width - 0.5) * -2 * LEAN.yaw, ((e.clientY - box.top) / box.height - 0.5) * -2 * LEAN.nod];
      ask();
    }, listen);
    root.addEventListener("pointerleave", () => {
      leanTo = [0, 0];
      ask();
    }, listen);
  }
  const onScroll = () => {
    const w = Math.min(1, Math.max(0, -root.getBoundingClientRect().top / root.clientHeight));
    if (w === near) return;
    near = w;
    ask();
  };
  addEventListener("scroll", onScroll, { ...listen, passive: true });
  const inView = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    before = 0;
    stay();
    ask();
  });
  inView.observe(root);
  document.addEventListener("visibilitychange", () => stay(), listen);

  // -- the one with depth --------------------------------------------------------------

  const stageNow = () => {
    const css = getComputedStyle(root);
    spread = Number(css.getPropertyValue("--spread")) || 1;
    beside = css.getPropertyValue("--beside").trim() === "1";
    return { w: root.clientWidth, h: root.clientHeight, m: parseFloat(getComputedStyle(ruler).width) / 10, x: scene.offsetLeft, y: scene.offsetTop };
  };
  const measure = () => {
    const s = stageNow();
    lit?.size(s);
    ask();
  };
  const sized = new ResizeObserver(measure);
  const lost = (/** @type {Event} */ e) => {
    e.preventDefault();
    root.toggleAttribute("data-lit", false); // the CSS line is still there
    lit = null;
  };

  async function light() {
    const net = /** @type {any} */ (navigator).connection;
    if (net?.saveData || /(^|-)2g$/.test(net?.effectiveType ?? "")) return;
    // the first screen first: three.js comes when the page has nothing better to do
    await new Promise((go) => ("requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 300)));
    if (!live) return;
    const { buildLooks } = await import("./looks-gl.js");
    const css = getComputedStyle(root);
    const token = (/** @type {string} */ key) => css.getPropertyValue(key).trim();
    const lite = matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
    $("[data-canvas]").replaceChildren(canvas);
    const made = await buildLooks(canvas, {
      people: items.map((el) => /** @type {HTMLImageElement} */ (el.querySelector("img"))),
      tokens: { ground: token("--c-ground"), ink: token("--c-ink") },
      lite,
    });
    if (!live) return made.dispose();
    canvas.addEventListener("webglcontextlost", lost, listen);
    made.size(stageNow());
    await made.warm();
    // the page's own arrival ends first
    await Promise.all(root.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {})));
    if (!live || made.lost()) return made.dispose();
    lit = made;
    measure();
    root.toggleAttribute("data-lit", true);
  }

  root.toggleAttribute("data-live", true);
  measure();
  sized.observe(root);
  onScroll();
  byThemselves(!root.contains(document.activeElement));
  light().catch(() => {}); // no WebGL, or too slow for it: the CSS line stays

  return () => {
    live = false;
    on.abort();
    inView.disconnect();
    sized.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(wait);
    lit?.dispose();
    lit = null;
    canvas.remove();
    for (const el of tinted) el.style.removeProperty("--tone");
    root.toggleAttribute("data-live", false);
    root.toggleAttribute("data-lit", false);
  };
}
