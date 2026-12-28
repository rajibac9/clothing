/**
 * What HangEngine.jsx runs once the garment is near (ADR 0026): cloth, turning
 * it on its hanger, right round if the store photographed its back (ADR 0028),
 * and "Look closer". Kept apart so no page pays for it before
 * its garment is on screen. What can't hang stands on the table instead
 * (table/stand.js; ADR 0030): it turns a little under your hand, and Add to Bag
 * picks it up. A shoe floats over its shadow, as on its wheel (ADR 0031): its
 * photo as it is, no canvas; "Look closer" and a small hop.
 */

import { getEngineState, subscribeEngine } from "../engine/store.js";
import { createHang } from "./hang.js";
import { spring, wind } from "./path.js";
import { bothSides, ROUND_SPRING, seamOf } from "./round.js";

const CLOSE = 2.2;
const ZOOM_SPRING = Object.freeze({ k: 70, c: 2 * Math.sqrt(70) }); // no overshoot
const MAX_TURN = 38;
const STANDING_TURN = 24; // a thing on the table: a photo has one good side
const LIFT_SPRING = Object.freeze({ k: 42, c: 2 * Math.sqrt(42) }); // picked up, set down (table/run-table.js)
const HALF_TURN = 0.55; // of the section's width (at most 520 px): dragging this far shows the other side
/** @typedef {NonNullable<Awaited<ReturnType<typeof import("./cloth.js").hangCloth>>>} Stage */

const clamp = (/** @type {number} */ x, /** @type {number} */ a, /** @type {number} */ b) => Math.min(b, Math.max(a, x));

/**
 * @param {HTMLButtonElement} button
 * @param {{ closer: boolean, back: { src: string, srcSet?: string, sizes?: string, alt: string } | null,
 *           said: (near: boolean) => void, turned: (away: boolean | null) => void }} how
 *   closer = the piece page: it can be looked at up close; back = its photo from behind;
 *   said, turned tell the buttons which way they go (null = there is no back after all)
 * @returns {(() => void) | undefined} stop
 */
export function hangOne(button, { closer, back, said, turned }) {
  const root = /** @type {HTMLElement | null} */ (button.closest("[data-station]"));
  const fig = /** @type {HTMLElement | null | undefined} */ (root?.querySelector("[data-garment]"));
  const img = /** @type {HTMLImageElement | null | undefined} */ (fig?.querySelector("[data-garment-img]"));
  const form = /** @type {HTMLElement | null | undefined} */ (root?.querySelector("form"));
  if (!root || !fig || !img) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const disc = /** @type {HTMLElement | null} */ (fig.hasAttribute("data-standing") ? fig.querySelector("[data-disc]") : null);
  const floating = fig.hasAttribute("data-floating");
  const flat = floating || Boolean(disc); // a square picture with the thing at its foot
  const lift = { x: 0, v: 0 };
  const most = disc ? STANDING_TURN : MAX_TURN;
  const body = createHang();
  const lens = { x: 1, v: 0 };
  const at = { x: 0, y: 0, wantX: 0, wantY: 0 }; // what the lens is over, in px of the section
  const turn = { x: 0, v: 0, want: 0 };
  let rest = 0; // where it comes to rest: a multiple of 180, odd = its back to you
  let round = false; // on its way there
  let seam = 0.5;
  let behind = -1; // the back's place among the stage's photos, once it is there
  const front = { src: img.getAttribute("src") ?? "", srcset: img.getAttribute("srcset"), alt: img.alt };
  let open = false;
  let blow = 0;
  let day = 0;
  let drift = 0;
  let scrollY = window.scrollY;
  let raf = 0;
  let last = 0;
  let slow = 0;
  let inView = false;
  let hanging = false;
  let refused = floating;
  /** @type {Stage | null} */
  let stage = null;
  /** @type {{ id: number, x: number, y: number, on: boolean, touch: boolean } | null} */
  let drag = null;
  let dragged = false;
  let dead = false;

  /** The photo inside its box: contained, from the top (Station.module.css). @returns {import("./cloth.js").Layout} */
  function layout() {
    const box = /** @type {HTMLElement} */ (root).getBoundingClientRect();
    const f = /** @type {HTMLElement} */ (fig).getBoundingClientRect();
    const shape = (img?.naturalWidth || 4) / (img?.naturalHeight || 5);
    const gw = Math.min(f.width, f.height * shape);
    const gh = gw / shape;
    const xa = f.left - box.left + f.width / 2;
    const t = form?.getBoundingClientRect() ?? f;
    if (flat && img) {
      const i = img.getBoundingClientRect();
      // the lens needs only the picture's box; the table measures itself (tableLayout)
      return { w: box.width, h: box.height, xa: i.left - box.left + i.width / 2, ya: i.top - box.top, gw: i.width, gh: i.height, dir: 1, run: 0, slope: 0, rod: 0, taper: 0, before: 0, far: 0, shop: [0, 0, 0, 0] };
    }
    return {
      w: box.width, h: box.height, xa, ya: f.top - box.top + gh * 0.06, gw, gh, dir: 1, run: 0, slope: 0,
      rod: Math.max(2, gh * 0.0052), taper: 1.25, before: xa + 20, far: box.width - xa + 20,
      shop: [t.left - box.left, t.top - box.top, t.right - box.left, t.bottom - box.top],
    };
  }

  /** @param {number} now */
  function frame(now) {
    raf = 0;
    if (stage && !root?.hasAttribute("data-cloth")) unhang(true); // the GPU took it away
    const dt = Math.min(0.034, last ? (now - last) / 1000 : 1 / 60);
    if (stage && last && inView) {
      slow = now - last > 45 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 24) unhang(true);
    }
    last = now;
    const box = /** @type {HTMLElement} */ (root).getBoundingClientRect();
    const vh = window.innerHeight || 1;
    const speed = (window.scrollY - scrollY) / vh / dt;
    scrollY = window.scrollY;
    drift = (box.top + box.height / 2) / vh - 0.5;
    let resting = true;
    const was = turn.x;
    if (motion.matches) {
      body.still();
      blow = turn.v = 0;
      turn.x = turn.want = rest;
      round = false;
      lens.x = open ? CLOSE : 1;
      lens.v = 0;
      at.x = at.wantX;
      at.y = at.wantY;
    } else {
      blow += (wind(speed) - blow) * (1 - Math.exp(-dt * 12));
      if (round && Math.abs(turn.want - turn.x) < 1 && Math.abs(turn.v) < 8) round = false;
      const by = drag?.on ? { k: 160, c: 24 } : round ? ROUND_SPRING : { k: 46, c: 5.5 }; // follows a hand, swings back alone
      spring(turn, turn.want, by.k, by.c, dt);
      resting = body.step(dt, { air: blow, turning: (turn.x - was) / dt });
      if (lift.x || lift.v) {
        spring(lift, 0, LIFT_SPRING.k, LIFT_SPRING.c, dt);
        if (Math.abs(lift.x) < 0.002 && Math.abs(lift.v) < 0.02) lift.x = lift.v = 0;
        else resting = false;
      }
      spring(lens, open ? CLOSE : 1, ZOOM_SPRING.k, ZOOM_SPRING.c, dt);
      const follow = 1 - Math.exp(-dt * 10);
      at.x += (at.wantX - at.x) * follow;
      at.y += (at.wantY - at.y) * follow;
      if (stage) day += (1 - day) * (1 - Math.exp(-dt * 3));
      const moving = Math.abs(turn.want - turn.x) + Math.abs(turn.v) > 0.05 || Math.abs(lens.v) > 0.002 || Math.abs((open ? CLOSE : 1) - lens.x) > 0.001;
      if (moving || Math.abs(blow) > 0.05 || (open && Math.hypot(at.wantX - at.x, at.wantY - at.y) > 0.3) || (stage && day < 0.99)) resting = false;
    }
    draw();
    if (!resting || drag?.on) raf = requestAnimationFrame(frame);
    else {
      last = 0;
      stage?.settled();
    }
  }

  /** The garment as the stage draws it: one side, or both while the seam is towards you. */
  function sides() {
    if (disc) return /** @type {any[]} */ ([{ s: 1, sx: 0, turn: clamp(turn.x, -most, most), lift: Math.max(0, lift.x) }]);
    const one = { s: 1, alpha: 1, part: 0, turn: 0, ...body.swing };
    if (behind < 0) return [{ ...one, turn: clamp(turn.x, -most, most), photo: 0 }]; // its back isn't here (yet)
    return bothSides(one, turn.x, turn.x, { front: 0, back: behind, seam });
  }

  /** The page's own picture shows the side you are looking at: for no WebGL, reduced motion and screen readers. */
  function show() {
    if (!back || !img) return;
    const away = facing();
    const now = away ? { src: back.src, srcset: back.srcSet ?? null, alt: back.alt } : front;
    img.alt = now.alt;
    if (stage || img.getAttribute("src") === now.src) return; // the stage draws both; its photo stays put
    if (now.srcset) img.srcset = now.srcset;
    else img.removeAttribute("srcset");
    img.src = now.src;
  }
  const facing = () => Math.abs(rest / 180) % 2 === 1;

  /** Come to rest `half` half-turns on from here. @param {number} half */
  function turnBy(half) {
    if (!back) return;
    rest += half * 180;
    turn.want = rest;
    round = true;
    // three turns round is the same as one, and the spring needn't know
    const spare = Math.trunc(rest / 360) * 360;
    rest -= spare;
    turn.want -= spare;
    turn.x -= spare;
    show();
    turned(facing());
    kick();
  }

  function draw() {
    const zoom = open || lens.x > 1.001 ? lens.x : 1;
    const f = /** @type {HTMLElement} */ (fig);
    if (floating) f.style.setProperty("--hop", Math.max(0, lift.x).toFixed(3));
    if (stage) {
      f.style.transform = "";
      stage.draw(sides(), { day, drift, zoom, fx: at.x, fy: at.y });
    } else if (zoom === 1) f.style.transform = "";
    else {
      // offsets, not rects: the figure is already being scaled
      const left = f.offsetLeft + (getComputedStyle(f).translate.startsWith("-50%") ? -f.offsetWidth / 2 : 0);
      f.style.transformOrigin = `${at.x - left}px ${at.y - f.offsetTop}px`;
      f.style.transform = `scale(${zoom.toFixed(4)})`;
    }
  }

  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  /** @param {boolean} yes @param {{ x: number, y: number }} [to] px in the section */
  function closerTo(yes, to) {
    if (!closer) return;
    open = yes;
    if (yes) {
      const box = layout();
      at.wantX = to?.x ?? box.xa;
      at.wantY = to?.y ?? box.ya + box.gh * (flat ? 0.7 : 0.38);
      if (lens.x < 1.01) {
        at.x = at.wantX;
        at.y = at.wantY;
      }
      if (img?.srcset) img.sizes = "220vw"; // the sharpest copy; cloth.js hangs it once it is here
    }
    root?.toggleAttribute("data-closer", yes);
    said(yes);
    kick();
  }

  /** What draws it: cloth on its bar, or the table. @returns {Promise<() => Promise<Stage | null>>} */
  async function stageFor() {
    const on = /** @type {HTMLElement} */ (root);
    const photo = /** @type {HTMLImageElement} */ (img);
    if (!disc) {
      const { hangCloth } = await import("./cloth.js");
      return () => hangCloth(on, [photo], layout, kick);
    }
    const { setTable, tableLayout } = await import("../table/stand.js");
    return async () => /** @type {any} */ (await setTable(on, [photo], () => tableLayout(on, disc, photo, form, 6), kick));
  }

  async function rehang() {
    if (stage || hanging || refused || !inView || motion.matches || dead) return;
    if (/** @type {any} */ (navigator).connection?.saveData) return;
    hanging = true;
    const show3D = await stageFor();
    await /** @type {any} */ (document).activeViewTransition?.finished?.catch(() => {}); // it is still being carried here
    const made = inView && !dead ? await show3D() : null;
    hanging = false;
    if (!made) {
      refused = inView && !dead;
      return;
    }
    if (!inView || dead) return made.stop();
    stage = made;
    if (back) fetchBack(made);
    slow = 0;
    day = 0;
    draw();
    root?.toggleAttribute("data-cloth", true);
    body.push({ sway: 12, pitch: 40 }); // just hung: it settles
    kick();
  }
  /** The back's photo, after everything the page itself needs. @param {Stage} on */
  async function fetchBack(on) {
    if (document.readyState !== "complete") await new Promise((go) => window.addEventListener("load", go, { once: true }));
    if (stage !== on || !back) return;
    const photo = new Image();
    if (back.sizes) photo.sizes = back.sizes;
    if (back.srcSet) photo.srcset = back.srcSet;
    photo.src = back.src;
    try {
      const i = await on.add(photo);
      seam = Math.min(seamOf(/** @type {HTMLImageElement} */ (img)), seamOf(photo));
      if (stage === on) behind = i;
      kick();
    } catch {
      if (stage !== on) return;
      rest = turn.want = 0; // it still turns as far as its front allows
      show();
      back = null;
      turned(null);
      kick();
    }
  }
  /** @param {boolean} [forGood] */
  function unhang(forGood = false) {
    stage?.stop();
    stage = null;
    behind = -1;
    refused ||= forGood;
    if (back) {
      if (!forGood && rest) {
        rest = turn.x = turn.v = turn.want = 0; // out of sight: it is hung the right way again
        turned(false);
      }
      show();
    }
  }

  const local = (/** @type {PointerEvent | MouseEvent} */ e) => {
    const box = /** @type {HTMLElement} */ (root).getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const outside = (/** @type {EventTarget | null} */ t) =>
    Boolean(/** @type {Element | null} */ (t)?.closest?.("form, [data-tools]")) || !(open || fig.contains(/** @type {Node} */ (t)));

  /** @param {PointerEvent} e */
  function onDown(e) {
    dragged = false;
    if (e.button !== 0 || !e.isPrimary || outside(e.target)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType !== "mouse" };
  }
  /** @param {PointerEvent} e */
  function onMove(e) {
    if (e.pointerType === "mouse" && !drag?.on) {
      if (open) {
        const p = local(e);
        at.wantX = p.x;
        at.wantY = p.y;
        kick();
      } else if (!motion.matches && fig?.contains(/** @type {Node} */ (e.target))) {
        if (!round) turn.want = rest + (local(e).x / /** @type {HTMLElement} */ (root).clientWidth - 0.4) * 26;
        body.push({ sway: e.movementX * 0.2, pitch: e.movementY * -0.45, twist: e.movementX * 0.8 });
        kick();
      }
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.hypot(dx, dy) < 7 || (!open && Math.abs(dx) < Math.abs(dy))) return;
      if (open && !drag.touch) return; // a mouse already moves the lens
      drag.on = dragged = true;
      round = false;
      root?.setPointerCapture(e.pointerId);
      root?.toggleAttribute("data-dragging", true);
    }
    if (open) {
      const box = layout();
      at.wantX = clamp(at.wantX - dx / (CLOSE - 1), box.xa - box.gw / 2, box.xa + box.gw / 2);
      at.wantY = clamp(at.wantY - dy / (CLOSE - 1), box.ya, box.ya + box.gh);
      drag.x = e.clientX;
      drag.y = e.clientY;
    } else if (!motion.matches) {
      const far = dx / Math.min(520, /** @type {HTMLElement} */ (root).clientWidth);
      turn.want = behind < 0 ? rest + clamp(far * 90, -most, most) : rest + clamp((far * 180) / HALF_TURN, -360, 360);
    }
    kick();
  }
  /** @param {PointerEvent} e */
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const turning = drag.on && !open && behind >= 0;
    drag = null;
    root?.toggleAttribute("data-dragging", false);
    // the nearest side, or the one a flick was heading for; never more than once round
    if (turning) return turnBy(clamp(Math.round((turn.x + clamp(turn.v, -600, 600) * 0.15 - rest) / 180), -2, 2));
    turn.want = rest;
    kick();
  }
  const onLeave = () => {
    turn.want = rest;
    kick();
  };
  /** @param {MouseEvent} e */
  function onClick(e) {
    const side = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-side-button]"));
    if (side) return (side.dataset.sideButton === "back") === facing() ? undefined : turnBy(rest > 0 ? -1 : 1);
    if (/** @type {Element} */ (e.target).closest("[data-closer-button]")) return closerTo(!open);
    if (dragged) {
      dragged = false;
      e.preventDefault();
      return;
    }
    if (outside(e.target)) return;
    if (closer) closerTo(!open, local(e));
    else if (!e.metaKey && !e.ctrlKey && !e.shiftKey) unhang(); // on its way to its own page, as the same picture
  }
  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (!open) return;
    if (e.key === "Escape") return closerTo(false);
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step || document.activeElement !== button) return;
    e.preventDefault();
    const box = layout();
    at.wantX = clamp(at.wantX + step[0] * box.gw * 0.12, box.xa - box.gw / 2, box.xa + box.gw / 2);
    at.wantY = clamp(at.wantY + step[1] * box.gh * 0.12, box.ya, box.ya + box.gh);
    kick();
  }
  const onScroll = () => {
    if (inView && !motion.matches) kick();
  };
  let picked = getEngineState().picked;
  const unpick = subscribeEngine(() => {
    const now = getEngineState().picked;
    if (now === picked) return;
    picked = now;
    if (motion.matches || now?.split("#")[0] !== form?.dataset.piece) return;
    body.push({ pitch: 85, sway: 14 });
    if (flat) lift.v = 15;
    kick();
  });
  const noNativeDrag = (/** @type {Event} */ e) => e.preventDefault();
  const onMotion = () => {
    if (motion.matches) unhang();
    else rehang();
    kick();
  };
  const watch = new IntersectionObserver(
    ([e]) => {
      inView = e.isIntersecting;
      if (inView) {
        scrollY = window.scrollY;
        rehang();
      } else {
        if (open) closerTo(false);
        unhang();
      }
    },
    { rootMargin: "20% 0px" },
  );

  watch.observe(root);
  motion.addEventListener("change", onMotion);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("keydown", onKey);
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onUp);
  root.addEventListener("pointerleave", onLeave);
  root.addEventListener("click", onClick);
  root.addEventListener("dragstart", noNativeDrag);
  root.toggleAttribute("data-hung", true);
  return () => {
    dead = true;
    cancelAnimationFrame(raf);
    watch.disconnect();
    unpick();
    unhang();
    fig.style.transform = "";
    root.toggleAttribute("data-closer", false);
    motion.removeEventListener("change", onMotion);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("keydown", onKey);
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onUp);
    root.removeEventListener("pointerleave", onLeave);
    root.removeEventListener("click", onClick);
    root.removeEventListener("dragstart", noNativeDrag);
  };
}
