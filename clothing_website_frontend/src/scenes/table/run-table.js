/**
 * Turns the table (ADR 0030). The server already drew it with its first thing
 * in front; this adds the motion and nothing else:
 *
 * - drag or flick sideways, horizontal wheel, arrow keys / Home / End, the
 *   arrows and the marks; it has no end, so there is always a next one. Vertical
 *   swipes always scroll the page (`touch-action: pan-y`);
 * - scrolling is walking up to it (ADR 0026): it turns its first thing to you
 *   as it comes into view, and you see more of its top the closer you stand;
 * - a pointer turns the thing in front a little, a click on one behind brings
 *   it round, a click on the front one opens it;
 * - Add to Bag picks it up off the table and sets it down again.
 *
 * Same split as the rail (rack/run-rail.js): CSS owns the layout and is the hit
 * area, a few unitless custom properties move it, and where the device can,
 * stand.js draws the same poses in 3D over it. Reduced motion, Save-Data: the
 * CSS table only, and things change places at once.
 */

import { getEngineState, subscribeEngine } from "../engine/store.js";
import { arriving, RAIL_SPRING, spring } from "../rack/path.js";
import { frontOf, offsetOf, seat, seatsFor, settleSeat, towards } from "./ring.js";

/** Picked up and set down: one push on a spring that never overshoots. */
const LIFT_SPRING = Object.freeze({ k: 42, c: 2 * Math.sqrt(42) });
const LIFT_PUSH = 15;

/**
 * @param {HTMLElement} root the table's section
 * @param {(what: string) => void} say announces the thing now in front
 * @returns {(() => void) | undefined} stop
 */
export function runTable(root, say) {
  const things = /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-thing]")]);
  const items = things.map((t) => /** @type {HTMLElement} */ (t.closest("li")));
  const marks = /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-knot]")]);
  const prev = /** @type {HTMLButtonElement | null} */ (root.querySelector("[data-prev]"));
  const next = /** @type {HTMLButtonElement | null} */ (root.querySelector("[data-next]"));
  const disc = /** @type {HTMLElement | null} */ (root.querySelector("[data-disc]"));
  const count = things.length;
  if (count === 0 || !disc) return;

  const seats = seatsFor(count);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const photos = /** @type {HTMLImageElement[]} */ (things.map((t) => t.querySelector("img[data-cloth-photo]")).filter(Boolean));
  const at = { x: 0, v: 0 }; // what is in front, in seats; it has no end
  const lifts = things.map(() => ({ x: 0, v: 0 }));
  const lean = { x: 0, want: 0 };
  const poses = things.map((_, i) => ({ ...seat(offsetOf(i, 0, seats), seats), lift: 0 }));
  // coming back to this page, the table is as you left it
  let active = Math.max(0, items.findIndex((li) => li.hasAttribute("data-on")));
  let target = active;
  at.x = active;
  /** @type {Awaited<ReturnType<typeof import("./stand.js").setTable>>} */
  let stage = null;
  let slow = 0;
  let glide = 0; // seats still to turn before it has arrived
  let rise = 0;
  let day = 0;
  let seen = true;
  let raf = 0;
  let last = 0;
  let wheelTimer = 0;
  let dragged = false;
  /** @type {{ id: number, x: number, y: number, from: number, pos: number, on: boolean, step: number } | null} */
  let drag = null;

  /** Show thing i's tag and mark it current everywhere. @param {number} i */
  function setActive(i) {
    if (i === active) return;
    active = i;
    items.forEach((li, j) => li.toggleAttribute("data-on", j === i));
    things.forEach((t, j) => (t.tabIndex = j === i ? 0 : -1));
    marks.forEach((k, j) => (j === i ? k.setAttribute("aria-current", "true") : k.removeAttribute("aria-current")));
    if (photos[i]) photos[i].sizes = photos[0].dataset.front ?? photos[i].sizes; // the one in front is seen large
  }

  /** Where the table is on screen: how far you still have to walk, and how high you stand. @param {number} dt */
  function look(dt) {
    const box = root.getBoundingClientRect(); // read once, before this frame writes anything
    const vh = window.innerHeight || 1;
    seen = box.bottom > 0 && box.top < vh;
    if (motion.matches) {
      glide = rise = 0;
      return true;
    }
    const to = root.hasAttribute("data-first") ? 0 : arriving(box.top / vh) * 0.75;
    const middle = Math.max(-1, Math.min(1, (box.top + box.height / 2) / vh - 0.5 - (vh - box.height) / vh / 2)); // 0 when it fills the screen
    const wantRise = middle * 0.34;
    glide += (to - glide) * (dt > 0 ? 1 - Math.exp(-dt * 9) : 1);
    rise += (wantRise - rise) * (dt > 0 ? 1 - Math.exp(-dt * 12) : 1);
    if (stage) day += (1 - day) * (1 - Math.exp(-dt * 3));
    return Math.abs(to - glide) < 0.0008 && Math.abs(wantRise - rise) < 0.0006 && (!stage || day > 0.99);
  }

  const placed = things.map(() => "");
  /** Put the CSS table where the poses are; a thing that hasn't moved isn't touched. */
  function place() {
    things.forEach((el, i) => {
      const q = poses[i];
      const now = `${q.s} ${q.sx} ${q.turn.toFixed(2)} ${q.lift.toFixed(3)}`;
      if (now === placed[i]) return;
      placed[i] = now;
      el.style.setProperty("--s", String(q.s));
      el.style.setProperty("--seat-x", String(q.sx));
      el.style.setProperty("--turn", q.turn.toFixed(2));
      el.style.setProperty("--picked", q.lift.toFixed(3));
      el.style.zIndex = String(q.z);
    });
  }

  /** @param {number} dt seconds; 0 = place without moving anything */
  function draw(dt) {
    let resting = look(dt);
    lean.x += (lean.want - lean.x) * (1 - Math.exp(-dt * 7));
    if (Math.abs(lean.want - lean.x) > 0.05) resting = false;
    const front = at.x - glide;
    things.forEach((_, i) => {
      const up = lifts[i];
      if (motion.matches) up.x = up.v = 0;
      else if (dt > 0 && (up.x || up.v)) {
        spring(up, 0, LIFT_SPRING.k, LIFT_SPRING.c, dt);
        if (Math.abs(up.x) < 0.002 && Math.abs(up.v) < 0.02) up.x = up.v = 0;
        else resting = false;
      }
      const q = seat(offsetOf(i, front, seats), seats);
      const turn = q.turn + (i === active && !drag?.on && !motion.matches ? lean.x : 0);
      Object.assign(poses[i], q, { turn, lift: Math.max(0, up.x) });
    });
    if (!stage || resting || dt === 0 || at.v !== 0) place(); // under the canvas it is only the hit area
    if (seen || dt === 0) stage?.draw(poses, { rot: front, rise, drift: rise * 2, day });
    return resting;
  }

  /** @param {number} now */
  function frame(now) {
    raf = 0;
    if (stage && !root.hasAttribute("data-cloth")) clear(true); // the GPU took it away
    if (stage && last && seen) {
      slow = now - last > 45 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 24) clear(true); // this device is happier with the CSS table
    }
    const dt = Math.min(0.034, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    if (drag?.on) {
      const v = (drag.pos - at.x) / dt;
      at.v += (v - at.v) * 0.35; // smoothed, so one late event isn't a flick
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
    if (drag?.on || at.x !== target || !resting) raf = requestAnimationFrame(frame);
    else {
      last = 0;
      stage?.settled();
    }
  }

  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  /** Turn to a place on the ring; it holds thing `frontOf(place)`. @param {number} to */
  function turnTo(to) {
    target = to;
    const i = frontOf(to, count, seats);
    if (i !== active) {
      setActive(i);
      say(`${items[i].dataset.name}, ${i + 1} of ${count}`);
    }
    kick();
  }
  /** @param {number} i the short way round to thing i */
  const go = (i) => turnTo(towards(((i % count) + count) % count, target, seats));

  // ---- in 3D, where the device can ----
  let near = false;
  let setting = false;
  let refused = false;
  async function setOut() {
    if (stage || setting || refused || !near || motion.matches || photos.length !== count) return;
    if (/** @type {any} */ (navigator).connection?.saveData) return;
    setting = true;
    const { setTable, tableLayout } = await import("./stand.js");
    const box = () => tableLayout(root, /** @type {HTMLElement} */ (disc), things[active], items[active].querySelector("[data-tag] > *"), seats);
    const made = near ? await setTable(root, photos, box, kick) : null;
    setting = false;
    if (!made) {
      refused = near;
      return;
    }
    if (!near) return made.stop();
    stage = made;
    slow = 0;
    day = 0;
    draw(0);
    root.toggleAttribute("data-cloth", true);
    kick();
  }
  /** @param {boolean} [forGood] */
  function clear(forGood = false) {
    if (stage) place();
    stage?.stop();
    stage = null;
    refused ||= forGood;
  }
  const watch = new IntersectionObserver(
    ([e]) => {
      near = e.isIntersecting;
      if (near) {
        setOut();
        kick();
      } else clear();
    },
    { rootMargin: "35% 0px" },
  );
  const onMotion = () => {
    if (motion.matches) clear();
    else setOut();
    kick();
  };

  /** Controls and the tag keep their own clicks and text selection. @param {EventTarget | null} t */
  const own = (t) => Boolean(/** @type {Element | null} */ (t)?.closest?.("[data-tag], [data-controls]"));

  /** @param {PointerEvent} e */
  function onDown(e) {
    dragged = false;
    if (e.button !== 0 || !e.isPrimary || own(e.target)) return;
    // a seat's width at the front, so the thing stays under the finger
    const step = Math.max(90, (/** @type {HTMLElement} */ (disc).offsetWidth / 2) * 0.64);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: target, pos: at.x, on: false, step };
  }
  /** @param {PointerEvent} e */
  function onMove(e) {
    if (e.pointerType === "mouse" && !drag && !motion.matches) {
      const box = root.getBoundingClientRect();
      lean.want = own(e.target) ? 0 : ((e.clientX - box.left) / box.width - 0.5) * 26;
      kick();
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      drag.on = dragged = true;
      drag.x = e.clientX; // start from here: no jump
      drag.pos = at.x;
      root.setPointerCapture(e.pointerId);
      root.toggleAttribute("data-dragging", true);
      kick();
      return;
    }
    if (count > 1) drag.pos -= dx / drag.step;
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
    active = -1; // announce even if the tag already changed under the finger
    turnTo(settleSeat(at.x, e.type === "pointerup" ? at.v : 0, was.from, count, seats));
  }
  /** @param {MouseEvent} e */
  function onClick(e) {
    const el = /** @type {Element} */ (e.target);
    if (dragged && !own(el)) {
      e.preventDefault();
      dragged = false;
      return;
    }
    const thing = /** @type {HTMLElement | null} */ (el.closest("[data-thing]"));
    if (thing && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      const i = things.indexOf(thing);
      if (i !== active) {
        e.preventDefault();
        go(i);
      } else {
        clear(); // it is coming with you: the same picture as an <img>, for the browser to carry over
        window.setTimeout(setOut, 4000); // unless the page never came
      }
    }
    const mark = /** @type {HTMLElement | null} */ (el.closest("[data-knot]"));
    if (mark) go(marks.indexOf(mark));
  }
  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const to = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: count - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const onThing = things.includes(/** @type {HTMLElement} */ (document.activeElement));
    go(to);
    if (onThing) things[active].focus({ preventScroll: true });
  }
  /** Sideways trackpad scroll turns it; vertical scroll is never touched. @param {WheelEvent} e */
  function onWheel(e) {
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
  const onLeave = () => {
    lean.want = 0;
    kick();
  };
  const onScroll = () => {
    if (near && !motion.matches) kick();
  };
  /** A size came off this table and into the bag. */
  let picked = getEngineState().picked;
  const unpick = subscribeEngine(() => {
    const now = getEngineState().picked;
    if (now === picked) return;
    picked = now;
    const i = items.findIndex((li) => li.dataset.slug === now?.split("#")[0]);
    if (i < 0 || motion.matches) return;
    lifts[i].v = LIFT_PUSH;
    kick();
  });
  const onPrev = () => go(active - 1);
  const onNext = () => go(active + 1);
  const noNativeDrag = (/** @type {Event} */ e) => e.preventDefault();

  things.forEach((t, j) => (t.tabIndex = j === active ? 0 : -1));
  if (prev) prev.disabled = false; // it goes round
  root.toggleAttribute("data-live", true);
  window.addEventListener("scroll", onScroll, { passive: true });
  watch.observe(root);
  motion.addEventListener("change", onMotion);
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onUp);
  root.addEventListener("click", onClick);
  root.addEventListener("keydown", onKey);
  root.addEventListener("wheel", onWheel, { passive: false });
  root.addEventListener("pointerleave", onLeave);
  root.addEventListener("dragstart", noNativeDrag);
  prev?.addEventListener("click", onPrev);
  next?.addEventListener("click", onNext);

  return () => {
    near = false;
    unpick();
    window.removeEventListener("scroll", onScroll);
    watch.disconnect();
    motion.removeEventListener("change", onMotion);
    clear();
    cancelAnimationFrame(raf);
    clearTimeout(wheelTimer);
    root.toggleAttribute("data-live", false);
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onUp);
    root.removeEventListener("click", onClick);
    root.removeEventListener("keydown", onKey);
    root.removeEventListener("wheel", onWheel);
    root.removeEventListener("pointerleave", onLeave);
    root.removeEventListener("dragstart", noNativeDrag);
    prev?.removeEventListener("click", onPrev);
    next?.removeEventListener("click", onNext);
  };
}
