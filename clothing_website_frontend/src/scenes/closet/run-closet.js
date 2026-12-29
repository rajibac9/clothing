/**
 * The closet, moving (ADR 0041). You move, it answers (ADR 0026): the pointer
 * leans you round it, a sideways drag, the arrows or a click slides the clothes
 * along the bar, scrolling walks you up to it. At rest nothing is drawn.
 *
 * Two drawings of one set of numbers (plan.js). The page's own CSS 3D is what
 * you click, always; when this device can, closet-gl.js draws the same closet lit, over it.
 */

import { createHang } from "../rack/hang.js";
import { RAIL_SPRING, spring } from "../rack/path.js";
import { DOOR, EYE, hangAt, placeOf } from "./plan.js";

/** Leaning with the pointer, degrees each way; and how gently. */
const LEAN = { yaw: 7, pitch: 3 };
const LEAN_SPRING = { k: 26, c: 2 * Math.sqrt(26) };
/** Scrolling the closet out of view brings you this much nearer (metres), and the doors this much wider (degrees). */
const WALK = { step: 0.4, doors: 7 };

const still = matchMedia("(prefers-reduced-motion: reduce)");

/**
 * @param {HTMLElement} root [data-closet]
 * @param {(words: string) => void} say
 * @returns {() => void} stop
 */
export function runCloset(root, say) {
  const $ = (/** @type {string} */ q) => /** @type {HTMLElement} */ (root.querySelector(q));
  const $$ = (/** @type {string} */ q) => /** @type {HTMLElement[]} */ ([...root.querySelectorAll(q)]);
  const canvas = document.createElement("canvas"); // ours to give up: a lost context never comes back to the same one
  const scene = $("[data-scene]");
  const ruler = $("[data-metre]");
  const items = $$("[data-hung]");
  const tags = $$("[data-tag]");
  const n = items.length;
  const on = new AbortController();
  const listen = { signal: on.signal };

  let live = true;
  let front = 0;
  /** Where the bar is and is going, in garments; no end either way. */
  const bar = { x: 0, v: 0 };
  let to = 0;
  const yaw = { x: 0, v: 0 };
  const pitch = { x: 0, v: 0 };
  let leanTo = [0, 0];
  let walked = 0;
  const cloth = items.map(() => createHang());
  let turns = items.map((_, i) => hangAt(placeOf(i, 0, n), n));
  /** @type {Awaited<ReturnType<typeof import("./closet-gl.js").buildCloset>> | null} */
  let lit = null;
  let frame = 0;
  let before = 0;
  let seen = true;

  // -- one frame ---------------------------------------------------------------

  /** @param {number} now */
  function tick(now) {
    frame = 0;
    const dt = Math.min(0.034, (now - (before || now - 16)) / 1000);
    before = now;
    let rest = true;
    if (still.matches) {
      bar.x = to;
      bar.v = 0;
    } else {
      if (!drag) spring(bar, to, RAIL_SPRING.k * 0.62, RAIL_SPRING.c * 0.79, dt);
      spring(yaw, leanTo[0], LEAN_SPRING.k, LEAN_SPRING.c, dt);
      spring(pitch, leanTo[1], LEAN_SPRING.k, LEAN_SPRING.c, dt);
      if (Math.abs(bar.x - to) < 0.0005 && Math.abs(bar.v) < 0.004) {
        bar.x = to;
        bar.v = 0;
      } else rest = false;
      for (const [q, aim] of /** @type {const} */ ([[yaw, leanTo[0]], [pitch, leanTo[1]]])) {
        if (Math.abs(q.x - aim) < 0.004 && Math.abs(q.v) < 0.02) {
          q.x = aim;
          q.v = 0;
        } else rest = false;
      }
    }
    const next = items.map((_, i) => hangAt(placeOf(i, bar.x, n), n));
    const poses = next.map((p, i) => {
      if (still.matches || !dt) return { ...p, sway: 0, hem: 0, twist: 0 };
      const was = turns[i];
      const jumped = Math.sign(p.x) !== Math.sign(was.x) && Math.abs(p.x) > 0.6; // gone round the end, unseen
      const settled = cloth[i].step(dt, jumped ? {} : { speed: ((p.x - was.x) / dt) * 0.5, turning: (p.turn - was.turn) / dt });
      if (!settled) rest = false;
      const q = cloth[i].swing;
      return { ...p, sway: -q.sway, hem: -q.hem, twist: q.twist };
    });
    turns = next;
    show(poses);
    if (!rest) ask();
    else before = 0;
  }
  const ask = () => {
    if (!frame && live && seen) frame = requestAnimationFrame(tick);
  };

  /** @param {import("./closet-gl.js").Hung[]} hung */
  function show(hung) {
    const step = still.matches ? 0 : walked * WALK.step;
    const doors = DOOR.open + (still.matches ? 0 : walked * WALK.doors);
    const turn = EYE.yaw + yaw.x;
    const nod = EYE.pitch + pitch.x;
    hung.forEach((p, i) => {
      const s = items[i].style;
      s.setProperty("--x", p.x.toFixed(4));
      s.setProperty("--z", p.z.toFixed(4));
      s.setProperty("--aside", `${p.turn.toFixed(2)}deg`);
      s.setProperty("--swing", `${(p.sway ?? 0).toFixed(2)}deg`);
      s.opacity = String(p.alpha);
      s.visibility = p.alpha > 0.01 ? "" : "hidden";
    });
    scene.style.setProperty("--yaw", `${turn.toFixed(3)}deg`);
    scene.style.setProperty("--nod", `${nod.toFixed(3)}deg`);
    scene.style.setProperty("--step", step.toFixed(4));
    scene.style.setProperty("--doors", `${doors.toFixed(2)}deg`);
    lit?.draw({ hung, yaw: turn, pitch: nod, step, doors });
  }

  // -- which one is in front -----------------------------------------------------

  /** @param {number} place on the endless bar @param {boolean} [aloud] */
  function goTo(place, aloud = true) {
    to = place;
    const i = ((Math.round(place) % n) + n) % n;
    if (i !== front) {
      front = i;
      items.forEach((el, k) => el.toggleAttribute("data-on", k === i));
      tags.forEach((el, k) => el.toggleAttribute("data-on", k === i));
      if (aloud) say(`${items[i].dataset.name}, ${i + 1} of ${n}`);
    }
    ask();
  }
  const step = (/** @type {number} */ by) => goTo(Math.round(to) + by);

  $("[data-prev]")?.addEventListener("click", () => step(-1), listen);
  $("[data-next]")?.addEventListener("click", () => step(1), listen);
  items.forEach((el, i) => {
    el.addEventListener("click", (e) => {
      if (moved) return e.preventDefault(); // the end of a drag
      if (i === front) return; // the one in front is a link to its page
      e.preventDefault();
      goTo(Math.round(to) + placeOf(i, Math.round(to), n));
    }, listen);
    el.addEventListener("keydown", (e) => {
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!by) return;
      e.preventDefault();
      step(by);
      items[front].focus({ preventScroll: true });
    }, listen);
    // a hand going along the bar
    el.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse" || drag || still.matches) return;
      cloth[i].push({ sway: e.movementX > 0 ? 26 : -26, twist: i === front ? 20 : 45 });
      ask();
    }, listen);
  });

  // -- a drag along the bar --------------------------------------------------------

  /** @type {{ id: number, x: number, at: number, t: number, v: number } | null} */
  let drag = null;
  let moved = false;
  const reach = () => root.clientWidth < 832 ? 130 : 210; // px of drag to the next garment
  const stage = $("[data-stage3d]");
  stage.addEventListener("pointerdown", (e) => {
    moved = false;
    if (e.button !== 0 || n < 2) return;
    drag = { id: e.pointerId, x: e.clientX, at: bar.x, t: e.timeStamp, v: 0 };
  }, listen);
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const by = (drag.x - e.clientX) / reach();
    if (!moved && Math.abs(by) * reach() < 6) return;
    if (!moved) {
      moved = true;
      root.toggleAttribute("data-dragging", true);
    }
    const x = drag.at + by;
    const dt = Math.max(1, e.timeStamp - drag.t) / 1000;
    drag.v = drag.v * 0.6 + ((x - bar.x) / dt) * 0.4;
    drag.t = e.timeStamp;
    bar.x = x;
    goTo(x, false);
  }, listen);
  const drop = (/** @type {PointerEvent} */ e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { v, at } = drag;
    drag = null;
    root.toggleAttribute("data-dragging", false);
    if (!moved) return;
    bar.v = v;
    const aim = Math.round(bar.x + Math.max(-14, Math.min(14, v)) * 0.12);
    goTo(Math.max(Math.round(at) - 3, Math.min(Math.round(at) + 3, aim)));
  };
  addEventListener("pointerup", drop, listen);
  addEventListener("pointercancel", drop, listen);
  stage.addEventListener("dragstart", (e) => e.preventDefault(), listen);

  // -- where you stand --------------------------------------------------------------

  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    root.addEventListener("pointermove", (e) => {
      if (still.matches) return;
      const box = root.getBoundingClientRect();
      leanTo = [((e.clientX - box.left) / box.width - 0.5) * -2 * LEAN.yaw, ((e.clientY - box.top) / box.height - 0.5) * -2 * LEAN.pitch];
      ask();
    }, listen);
    root.addEventListener("pointerleave", () => {
      leanTo = [0, 0];
      ask();
    }, listen);
  }
  const onScroll = () => {
    const w = Math.min(1, Math.max(0, -root.getBoundingClientRect().top / root.clientHeight));
    if (w === walked) return;
    walked = w;
    ask();
  };
  addEventListener("scroll", onScroll, { ...listen, passive: true });
  const inView = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    ask();
  });
  inView.observe(root);

  // -- the lit one ---------------------------------------------------------------------

  const measure = () => {
    lit?.size({ w: root.clientWidth, h: root.clientHeight, m: parseFloat(getComputedStyle(ruler).width) / 10, x: scene.offsetLeft, y: scene.offsetTop });
    ask();
  };
  const sized = new ResizeObserver(measure);
  const lost = (/** @type {Event} */ e) => {
    e.preventDefault();
    root.toggleAttribute("data-lit", false); // the CSS closet is still there
    lit = null;
  };

  async function light() {
    const net = /** @type {any} */ (navigator).connection;
    if (net?.saveData || /(^|-)2g$/.test(net?.effectiveType ?? "")) return;
    // the first screen first: three.js comes when the page has nothing better to do
    await new Promise((go) => ("requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 300)));
    if (!live) return;
    const { buildCloset } = await import("./closet-gl.js");
    const css = getComputedStyle(root);
    const token = (/** @type {string} */ name) => css.getPropertyValue(name).trim();
    const lite = matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
    $("[data-canvas]").replaceChildren(canvas);
    const made = await buildCloset(canvas, {
      clothes: items.map((el) => /** @type {HTMLImageElement} */ (el.querySelector("img"))),
      standing: $$("[data-stands]").map((el) => ({
        img: /** @type {HTMLImageElement} */ (el.querySelector("img")),
        x: Number(el.dataset.x), y: Number(el.dataset.y), z: Number(el.dataset.z), w: Number(el.dataset.w), turn: Number(el.dataset.turn),
      })),
      tokens: { ground: token("--c-ground"), ink: token("--c-ink"), stone: token("--c-stone"), earth: token("--c-earth") },
      lite,
    });
    if (!live) return made.dispose();
    lit = made;
    canvas.addEventListener("webglcontextlost", lost, listen);
    sized.observe(root);
    measure();
    // the page's own doors finish opening first
    await Promise.all($$("[data-door]").flatMap((d) => d.getAnimations()).map((a) => a.finished.catch(() => {})));
    if (live && lit) root.toggleAttribute("data-lit", true);
  }

  root.toggleAttribute("data-live", true);
  onScroll();
  light().catch(() => {}); // no WebGL, or too slow for it: the CSS closet stays

  return () => {
    live = false;
    on.abort();
    inView.disconnect();
    sized.disconnect();
    cancelAnimationFrame(frame);
    lit?.dispose();
    lit = null;
    canvas.remove();
    root.toggleAttribute("data-live", false);
    root.toggleAttribute("data-lit", false);
  };
}

