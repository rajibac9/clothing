/**
 * Turns the shoe wheel (ADR 0031). The server already drew it with its first
 * shoe in focus; this adds the motion and nothing else:
 *
 * - drag the ridged wheel, or the shoes themselves; flick, sideways scroll,
 *   arrow keys / Home / End, or a click on either half of the wheel. It has no
 *   end. Vertical swipes always scroll the page (`touch-action: pan-y`);
 * - scrolling to it rolls the first shoe up the circle into place (ADR 0026);
 * - a click on another shoe brings it round, a click on the one in focus opens it;
 * - Add to Bag gives the shoe a small hop.
 *
 * CSS owns the layout; a few unitless custom properties move it. Reduced motion:
 * shoes change places at once.
 */

import { getEngineState, subscribeEngine } from "../engine/store.js";
import { arriving, RAIL_SPRING, spring } from "../rack/path.js";
import { frontOf, offsetOf, seatsFor, settleSeat, towards } from "../table/ring.js";
import { DRAG_STEPS, ridges, stand } from "./arc.js";

/** The hop: one push on a spring that never overshoots. */
const HOP = Object.freeze({ k: 60, c: 2 * Math.sqrt(60), push: 14 });

/**
 * @param {HTMLElement} root the section
 * @param {(what: string) => void} say announces the shoe now in focus
 * @returns {(() => void) | undefined} stop
 */
export function runOrbit(root, say) {
  const shoes = /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-thing]")]);
  const items = shoes.map((t) => /** @type {HTMLElement} */ (t.closest("li")));
  const wheel = /** @type {HTMLElement | null} */ (root.querySelector("[data-wheel]"));
  const marks = /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-ridge]")]);
  const count = shoes.length;
  if (count === 0) return;

  const seats = seatsFor(count);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const at = { x: 0, v: 0 }; // what is in focus, in steps; it has no end
  const hops = shoes.map(() => ({ x: 0, v: 0 }));
  const placed = shoes.map(() => "");
  // coming back to this page, the wheel is as you left it
  let active = Math.max(0, items.findIndex((li) => li.hasAttribute("data-on")));
  let target = active;
  at.x = active;
  let glide = 0; // steps still to roll before it has arrived
  let raf = 0;
  let last = 0;
  let near = false;
  let wheelTimer = 0;
  let dragged = false;
  /** @type {{ id: number, x: number, y: number, from: number, pos: number, on: boolean, step: number, wheel: boolean } | null} */
  let drag = null;

  /** Show shoe i's name and sizes, and mark it current everywhere. @param {number} i */
  function setActive(i) {
    if (i === active) return;
    active = i;
    items.forEach((li, j) => li.toggleAttribute("data-on", j === i));
    shoes.forEach((t, j) => (t.tabIndex = j === i ? 0 : -1));
    wheel?.setAttribute("aria-valuenow", String(i + 1));
    wheel?.setAttribute("aria-valuetext", `${items[i].dataset.name}, ${i + 1} of ${count}`);
  }

  /** @param {number} dt seconds; 0 = place without moving anything @returns {boolean} at rest */
  function draw(dt) {
    const box = root.getBoundingClientRect(); // read once, before this frame writes anything
    const to = motion.matches || root.hasAttribute("data-first") ? 0 : arriving(box.top / (window.innerHeight || 1)) * 0.9;
    glide += (to - glide) * (dt > 0 && !motion.matches ? 1 - Math.exp(-dt * 9) : 1);
    let resting = Math.abs(to - glide) < 0.0008;
    const front = at.x - glide;
    shoes.forEach((el, i) => {
      const hop = hops[i];
      if (motion.matches) hop.x = hop.v = 0;
      else if (dt > 0 && (hop.x || hop.v)) {
        spring(hop, 0, HOP.k, HOP.c, dt);
        if (Math.abs(hop.x) < 0.002 && Math.abs(hop.v) < 0.02) hop.x = hop.v = 0;
        else resting = false;
      }
      const p = stand(offsetOf(i, front, seats));
      const now = `${p.x} ${p.y} ${p.s} ${p.lean} ${hop.x.toFixed(3)}`;
      if (now === placed[i]) return;
      placed[i] = now;
      el.style.setProperty("--wheel-x", String(p.x));
      el.style.setProperty("--wheel-y", String(p.y));
      el.style.setProperty("--s", String(p.s));
      el.style.setProperty("--wheel-lean", String(p.lean));
      el.style.setProperty("--hop", Math.max(0, hop.x).toFixed(3));
      el.style.zIndex = String(p.z);
    });
    ridges(front).forEach((r, i) => {
      marks[i]?.style.setProperty("--wheel-x", String(r.x));
      marks[i]?.style.setProperty("--ridge-w", String(r.w));
    });
    return resting;
  }

  /** @param {number} now */
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.034, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    if (drag?.on) {
      at.v += ((drag.pos - at.x) / dt - at.v) * 0.35; // smoothed, so one late event isn't a flick
      at.x = drag.pos;
      setActive(frontOf(at.x, count, seats));
    } else if (motion.matches) {
      at.x = target;
      at.v = 0;
    } else {
      spring(at, target, RAIL_SPRING.k, RAIL_SPRING.c, dt);
      if (Math.abs(at.x - target) < 0.0006 && Math.abs(at.v) < 0.004) {
        at.x = target;
        at.v = 0;
      }
    }
    const resting = draw(dt);
    if (drag?.on || at.x !== target || !resting) kick();
    else last = 0;
  }
  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  /** Turn to a place on the circle; it holds shoe `frontOf(place)`. @param {number} to */
  function turnTo(to) {
    target = to;
    const i = frontOf(to, count, seats);
    if (i !== active) {
      setActive(i);
      say(`${items[i].dataset.name}, ${i + 1} of ${count}`);
    }
    kick();
  }
  /** @param {number} i the short way round to shoe i */
  const go = (i) => turnTo(towards(((i % count) + count) % count, target, seats));

  /** The name, sizes and buttons keep their own clicks and text selection. @param {EventTarget | null} t */
  const own = (t) => Boolean(/** @type {Element | null} */ (t)?.closest?.("[data-tag]"));
  const onWheelBar = (/** @type {EventTarget | null} */ t) => Boolean(wheel && t instanceof Node && wheel.contains(t));

  /** @param {PointerEvent} e */
  function onDown(e) {
    dragged = false;
    if (e.button !== 0 || !e.isPrimary || own(e.target)) return;
    const bar = onWheelBar(e.target);
    // the ridge stays under the finger; dragging the shoes, a shoe does, more or less
    const step = bar && wheel ? wheel.offsetWidth / DRAG_STEPS : Math.max(90, shoes[active].offsetWidth * 0.7);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: target, pos: at.x, on: false, step, wheel: bar };
  }
  /** @param {PointerEvent} e */
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dx) < (drag.wheel ? 3 : 7) || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      drag.on = dragged = true;
      drag.x = e.clientX; // start from here: no jump
      drag.pos = at.x;
      root.setPointerCapture(e.pointerId);
      root.toggleAttribute("data-dragging", true);
      kick();
      return;
    }
    if (count > 1) drag.pos += dx / drag.step; // pushing right rolls the next one up from the left
    drag.x = e.clientX;
    kick();
  }
  /** @param {PointerEvent} e */
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const was = drag;
    drag = null;
    root.toggleAttribute("data-dragging", false);
    if (!was.on) return;
    // the wheel may spin well past three shoes: it lands from wherever the finger left it
    const from = was.wheel ? Math.round(at.x) : was.from;
    active = -1; // announce even if the name already changed under the finger
    turnTo(settleSeat(at.x, e.type === "pointerup" ? at.v : 0, from, count, seats));
  }
  /** @param {MouseEvent} e */
  function onClick(e) {
    const el = /** @type {Element} */ (e.target);
    if (dragged && !own(el)) {
      e.preventDefault();
      dragged = false;
      return;
    }
    if (wheel && onWheelBar(el)) {
      const box = wheel.getBoundingClientRect();
      go(active + (e.clientX > box.left + box.width / 2 ? 1 : -1));
      return;
    }
    const shoe = /** @type {HTMLElement | null} */ (el.closest("[data-thing]"));
    if (!shoe || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const i = shoes.indexOf(shoe);
    if (i === active) return; // its own page
    e.preventDefault();
    go(i);
  }
  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || own(e.target)) return;
    const to = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: count - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const onShoe = shoes.includes(/** @type {HTMLElement} */ (document.activeElement));
    go(to);
    if (onShoe) shoes[active].focus({ preventScroll: true });
  }
  /** Sideways trackpad scroll turns it; vertical scroll is never touched. @param {WheelEvent} e */
  function onScrollWheel(e) {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey || count < 2) return;
    e.preventDefault();
    target += (e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX) / 320;
    setActive(frontOf(target, count, seats));
    kick();
    clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(() => {
      active = -1;
      turnTo(settleSeat(target, 0, target, count, seats));
    }, 140);
  }
  const onScroll = () => {
    if (near && !motion.matches) kick();
  };
  const watch = new IntersectionObserver(
    ([e]) => {
      near = e.isIntersecting;
      if (near) kick();
    },
    { rootMargin: "35% 0px" },
  );
  /** A pair came off this wheel and into the bag. */
  let picked = getEngineState().picked;
  const unpick = subscribeEngine(() => {
    const now = getEngineState().picked;
    if (now === picked) return;
    picked = now;
    const i = items.findIndex((li) => li.dataset.slug === now?.split("#")[0]);
    if (i < 0 || motion.matches) return;
    hops[i].v = HOP.push;
    kick();
  });
  const noNativeDrag = (/** @type {Event} */ e) => e.preventDefault();

  /** @type {[EventTarget, string, any, AddEventListenerOptions?][]} */
  const wired = [
    [window, "scroll", onScroll, { passive: true }],
    [motion, "change", kick],
    [root, "pointerdown", onDown],
    [root, "pointermove", onMove],
    [root, "pointerup", onUp],
    [root, "pointercancel", onUp],
    [root, "click", onClick],
    [root, "keydown", onKey],
    [root, "wheel", onScrollWheel, { passive: false }],
    [root, "dragstart", noNativeDrag],
  ];
  shoes.forEach((t, j) => (t.tabIndex = j === active ? 0 : -1));
  root.toggleAttribute("data-live", true);
  wired.forEach(([on, type, fn, how]) => on.addEventListener(type, fn, how));
  watch.observe(root);

  return () => {
    unpick();
    watch.disconnect();
    cancelAnimationFrame(raf);
    clearTimeout(wheelTimer);
    root.toggleAttribute("data-live", false);
    wired.forEach(([on, type, fn, how]) => on.removeEventListener(type, fn, how));
  };
}
