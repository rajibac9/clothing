/**
 * Moves the Rack (ADR 0022). The server already drew the rail with its first
 * piece in front; this island adds the motion and nothing else:
 *
 * - drag or flick sideways, horizontal wheel, arrow keys / Home / End, the
 *   arrows and the knots; vertical swipes always scroll the page
 *   (`touch-action: pan-y`, and a drag starts only when it is mostly sideways);
 * - cloth trails behind its hook by speed and swings to rest (hang.js);
 * - scrolling is walking past (ADR 0026): the clothes glide forward as their
 *   rail comes into view, the air you move swings them one after another, and
 *   the bar's perspective follows your eye;
 * - a pointer brushing the front garment moves it, and so does taking its size
 *   off the rail (Add to Bag, through the engine store);
 * - hovering a queued garment parts its neighbours and turns it towards you;
 * - Front | Back turns the garment in front right round, where the store
 *   photographed its back (round.js; ADR 0029); it faces you again once it
 *   leaves the front;
 * - a click on a queued garment brings it forward; on the front one, its link
 *   opens the piece.
 *
 * It writes a few unitless custom properties per garment; CSS owns the layout,
 * so nothing is measured per frame. The loop stops when everything rests.
 *
 * Where the device can, the same poses also drive real cloth (cloth.js, loaded
 * when the rail comes near; ADR 0024). The CSS rail stays underneath as the
 * hit area, and takes over again if WebGL is missing, lost or too slow.
 * Reduced motion, Save-Data: the CSS rail only; pieces swap at once, no sway.
 */

import { getEngineState, subscribeEngine } from "../engine/store.js";
import { createHang } from "./hang.js";
import { arriving, RAIL_SPRING, resist, settle, slot, spring, tilt, wind } from "./path.js";
import { backShows, bothSides, ROUND_SPRING, seamOf, wrap } from "./round.js";

/**
 * @param {HTMLElement} root the rail's section
 * @param {(what: string) => void} say announces the piece now in front
 * @returns {(() => void) | undefined} stop
 */
export function runRail(root, say) {
  const hangs = /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-hang]")]);
  const items = hangs.map((h) => /** @type {HTMLElement} */ (h.closest("li")));
  const knots = /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-knot]")]);
  const prev = /** @type {HTMLButtonElement | null} */ (root.querySelector("[data-prev]"));
  const next = /** @type {HTMLButtonElement | null} */ (root.querySelector("[data-next]"));
  const count = hangs.length;
  if (count === 0) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const rail = { x: 0, v: 0 };
  const bodies = hangs.map(() => createHang());
  const lean = { x: 0, want: 0 }; // the front garment turns a little towards the pointer
  const poses = hangs.map((_, i) => ({ ...slot(i), ...bodies[i].swing, part: 0 }));
  const photos = /** @type {HTMLImageElement[]} */ (hangs.map((h) => h.querySelector("img[data-cloth-photo]")).filter(Boolean));
  /** @type {Awaited<ReturnType<typeof import("./cloth.js").hangCloth>>} */
  let stage = null;
  let slow = 0;
  // front and back: `away` = what was asked for, x → want = degrees it has turned; behind = the back's place on the stage
  const sides = items.map((li) => /** @type {HTMLElement | null} */ (li.querySelector("[data-sides]")));
  const flips = hangs.map(() => ({ x: 0, v: 0, want: 0, away: false, behind: -1, seam: 0.5, shown: false }));
  const angles = hangs.map((_, i) => slot(i).turn);
  const fronts = photos.map((img) => ({ src: img.getAttribute("src") ?? "", srcset: img.getAttribute("srcset") }));
  /** Backs asked for on this stage. @type {Map<number, Promise<void>>} */
  const backs = new Map();
  const part = hangs.map(() => ({ x: 0, turn: 0 }));
  // coming back to this page, the rail is where you left it
  let active = Math.max(0, items.findIndex((li) => li.hasAttribute("data-on")));
  let target = active;
  rail.x = active;
  const lastS = hangs.map((_, i) => slot(i - rail.x).s);
  const air = hangs.map(() => 0); // the wind of you walking past, reaching each garment after the one before
  const eye = { x: 0, want: 0, middle: 0 }; // where you stand, from the pointer and the scroll
  const opening = root.hasAttribute("data-first"); // the server's first picture is already in place
  let glide = 0; // pieces still to travel before this rail has arrived
  let scrollY = window.scrollY;
  let blow = 0;
  let day = 0;
  let seen = true;
  let hover = -1;
  let raf = 0;
  let last = 0;
  /** @type {{ id: number, x: number, y: number, from: number, pos: number, on: boolean, step: number } | null} */
  let drag = null;
  let dragged = false;
  let dir = 1; // -1 when the rail runs to the left (CSS --dir): pointers are mirrored into rail space
  let wheelTimer = 0;

  /** Show piece i's tag and mark it current everywhere. @param {number} i */
  function setActive(i) {
    if (i === active) return;
    active = i;
    items.forEach((li, j) => li.toggleAttribute("data-on", j === i));
    hangs.forEach((h, j) => (h.tabIndex = j === i ? 0 : -1));
    knots.forEach((k, j) => (j === i ? k.setAttribute("aria-current", "true") : k.removeAttribute("aria-current")));
    if (prev) prev.disabled = i === 0;
    if (next) next.disabled = i === count - 1;
    flips.forEach((f, j) => j !== i && f.away && turnTo(j, false));
    fetchSoon();
    if (photos[i]) photos[i].sizes = photos[0].dataset.front ?? photos[i].sizes; // the one in front is seen large
  }

  // ---- front and back ----
  /** @param {number} i @param {boolean} away */
  function turnTo(i, away) {
    const f = flips[i];
    if (!sides[i] || photos.length !== count || f.away === away) return;
    f.away = away;
    sides[i]?.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.sideButton === "back") === away)));
    if (!hanging) swing(i); // else as soon as the cloth hangs
  }
  /** @param {number} i */
  function swing(i) {
    const f = flips[i];
    if (!f.away) {
      f.want = 0;
      return kick();
    }
    bring(i).then(
      () => {
        if (!f.away || hanging) return;
        f.want = 180;
        kick();
      },
      () => noBack(i),
    );
  }
  /** Its photo never came: don't offer it. @param {number} i */
  function noBack(i) {
    turnTo(i, false);
    const box = sides[i];
    if (box) box.hidden = true;
  }
  /** @param {number} i */
  function bring(i) {
    const asked = backs.get(i) ?? fetchBack(i);
    backs.set(i, asked);
    return asked;
  }
  /** @param {number} i */
  async function fetchBack(i) {
    const on = stage;
    const { src = "", srcset, sizes } = sides[i]?.dataset ?? {};
    const photo = new Image();
    if (sizes) photo.sizes = sizes;
    if (srcset) photo.srcset = srcset;
    photo.src = src;
    await photo.decode();
    if (!on) return;
    const nth = await on.add(photo);
    if (stage !== on) return;
    flips[i].seam = Math.min(seamOf(photos[i]), seamOf(photo));
    flips[i].behind = nth;
  }
  /** The back of the one in front, once the page has everything it needs: then it turns at a touch. */
  function fetchSoon() {
    if (!stage || !sides[active] || sides[active]?.hidden) return;
    if (document.readyState !== "complete") return window.addEventListener("load", fetchSoon, { once: true });
    const i = active;
    bring(i).catch(() => noBack(i));
  }
  /** The CSS rail's own picture, for when there is no cloth. @param {number} i @param {boolean} back */
  function face(i, back) {
    if (flips[i].shown === back) return;
    flips[i].shown = back;
    const { src = "", srcset } = back ? /** @type {HTMLElement} */ (sides[i]).dataset : fronts[i];
    if (srcset) photos[i].srcset = srcset;
    else photos[i].removeAttribute("srcset");
    photos[i].src = src;
  }
  /** Every garment faces front, at once. @param {boolean} [forget] and nobody asked otherwise */
  function faceFront(forget = false) {
    flips.forEach((f, i) => {
      if (forget && f.away) turnTo(i, false);
      if (f.x) poses[i].turn = slot(i - rail.x).turn;
      f.x = f.v = f.want = 0;
      f.behind = -1;
      face(i, false);
    });
    backs.clear();
  }

  /** Where the rail is on screen, and how fast you are walking past it. @param {number} dt */
  function look(dt) {
    const box = root.getBoundingClientRect(); // read once, before this frame writes anything
    const vh = window.innerHeight || 1;
    seen = box.bottom > 0 && box.top < vh;
    const y = window.scrollY;
    const speed = dt > 0 ? (y - scrollY) / vh / dt : 0;
    scrollY = y;
    if (motion.matches) {
      blow = glide = eye.middle = 0;
      return true;
    }
    blow += (wind(speed) - blow) * (1 - Math.exp(-dt * 12));
    const to = opening ? 0 : arriving(box.top / vh);
    glide += (to - glide) * (dt > 0 ? 1 - Math.exp(-dt * 9) : 1);
    const middle = (box.top + box.height / 2) / vh - 0.5 - (vh - box.height) / vh / 2; // 0 when the rail fills the screen
    eye.middle += (middle - eye.middle) * (dt > 0 ? 1 - Math.exp(-dt * 12) : 1);
    eye.x += (eye.want - eye.x) * (1 - Math.exp(-dt * 5));
    if (stage) day += (1 - day) * (1 - Math.exp(-dt * 3));
    return Math.abs(blow) < 0.05 && Math.abs(to - glide) < 0.0008 && Math.abs(middle - eye.middle) < 0.0008 && Math.abs(eye.want - eye.x) < 0.004 && (!stage || day > 0.99);
  }

  const placed = hangs.map(() => "");
  const hitS = [...lastS]; // where the CSS rail has each garment now
  /** Put the CSS rail where the poses are; a garment that hasn't moved isn't touched. */
  function place() {
    hangs.forEach((el, i) => {
      const q = poses[i];
      const now = `${q.s} ${q.turn.toFixed(2)} ${q.sway.toFixed(3)} ${q.pitch.toFixed(2)} ${q.part.toFixed(3)}`;
      if (now === placed[i]) return;
      placed[i] = now;
      hitS[i] = q.s;
      const st = el.style;
      st.setProperty("--s", String(q.s));
      st.setProperty("--turn", q.turn.toFixed(2));
      st.setProperty("--sway", q.sway.toFixed(3));
      st.setProperty("--pitch", q.pitch.toFixed(2));
      st.setProperty("--part", q.part.toFixed(3));
      st.opacity = String(q.alpha);
      st.zIndex = String(q.z);
      st.visibility = q.alpha <= 0.01 ? "hidden" : "";
    });
  }

  /** @param {number} dt seconds; 0 = place without moving anything */
  function draw(dt) {
    let resting = look(dt);
    hangs.forEach((_, i) => {
      const at = slot(i - rail.x + glide);
      // sideways hook speed in stage widths/s; 0.54 = the rail's run on screen (xv − xa in the CSS)
      const speed = dt > 0 ? (-(at.s - lastS[i]) * 0.54) / dt : 0;
      const was = angles[i];
      lastS[i] = at.s;
      const p = part[i];
      const queued = i > active;
      const wantX = hover > active && queued && !motion.matches ? (i < hover ? -0.6 : i > hover ? 1.5 : 0) : 0;
      const wantTurn = i === hover && queued && !motion.matches ? -16 : 0;
      const ease = 1 - Math.exp(-dt * 14);
      p.x += (wantX - p.x) * ease;
      p.turn += (wantTurn - p.turn) * ease;
      const front = i === active && !drag?.on ? lean.x : 0;
      const f = flips[i];
      if (motion.matches) {
        f.x = f.want;
        f.v = 0;
      } else if (dt > 0 && (f.x !== f.want || f.v)) {
        spring(f, f.want, ROUND_SPRING.k, ROUND_SPRING.c, dt);
        if (Math.abs(f.want - f.x) < 0.1 && Math.abs(f.v) < 1) {
          f.x = f.want;
          f.v = 0;
        } else resting = false;
      }
      const turn = at.turn + p.turn + front + f.x;
      angles[i] = turn;
      const back = f.x !== 0 && backShows(f.x);
      if (!stage) face(i, back);
      const nth = Math.max(0, i - active);
      air[i] += ((nth === 0 ? blow : air[i - 1]) - air[i]) * (1 - Math.exp(-dt * 16));
      if (motion.matches) bodies[i].still();
      else if (dt > 0 && !bodies[i].step(dt, { speed, air: air[i], turning: (turn - was) / dt })) resting = false;
      if (Math.abs(wantX - p.x) > 0.01 || Math.abs(wantTurn - p.turn) > 0.05) resting = false;
      Object.assign(poses[i], bodies[i].swing, { s: at.s, turn: f.x ? wrap(turn - (back ? 180 : 0)) : turn, alpha: at.alpha, z: at.z, part: p.x });
    });
    const toLean = lean.want - lean.x;
    lean.x += toLean * (1 - Math.exp(-dt * 7));
    if (Math.abs(toLean) > 0.05) resting = false;
    // under the cloth the CSS rail is the hit area: it must be where the clothes are seen, but not while the page
    // scrolls (a style pass a frame is felt there), nor for cloth that only swings
    const slid = Math.abs(blow) < 0.5 && lastS.some((s, i) => Math.abs(s - hitS[i]) > 0.0008);
    if (!stage || resting || slid || dt === 0) place();
    if (seen || dt === 0) stage?.draw(flips.some((f) => f.x) ? poses.flatMap(round) : poses, { tilt: tilt(eye.middle), step: eye.x * 0.07, drift: eye.middle, day });
    return resting;
  }

  /** One garment as the stage draws it: its front, its back, or both on its way round. @param {typeof poses[number]} q @param {number} i */
  const round = (q, i) => {
    const { x, behind, seam } = flips[i];
    return x && behind >= 0 ? bothSides(q, angles[i], x, { front: i, back: behind, seam }) : [{ ...q, photo: i }];
  };

  /** @param {number} now */
  function frame(now) {
    raf = 0;
    if (stage && !root.hasAttribute("data-cloth")) unhang(true); // the GPU took it away
    if (stage && last && seen) {
      slow = now - last > 45 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 24) unhang(true); // this device is happier with the CSS rail
    }
    const dt = Math.min(0.034, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    if (drag?.on) {
      const want = resist(drag.pos, count);
      const v = (want - rail.x) / dt;
      rail.v += (v - rail.v) * 0.35; // smoothed, so one late event isn't a flick
      rail.x = want;
      setActive(Math.min(count - 1, Math.max(0, Math.round(rail.x))));
    } else if (motion.matches) {
      rail.x = target;
      rail.v = 0;
    } else {
      spring(rail, target, RAIL_SPRING.k, RAIL_SPRING.c, dt);
      if (Math.abs(rail.x - target) < 0.0006 && Math.abs(rail.v) < 0.004) {
        rail.x = target;
        rail.v = 0;
      }
    }
    const resting = draw(dt);
    if (drag?.on || rail.x !== target || !resting) raf = requestAnimationFrame(frame);
    else {
      last = 0;
      stage?.settled();
    }
  }

  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  /** @param {number} i */
  function go(i) {
    target = Math.min(count - 1, Math.max(0, i));
    hover = -1;
    if (target !== active) {
      setActive(target);
      say(`${items[target].dataset.name}, ${target + 1} of ${count}`);
    }
    kick();
  }

  /** The stage as Rail.module.css has it. @returns {import("./cloth.js").Layout} */
  function layout() {
    const rod = /** @type {HTMLElement} */ (root.querySelector("[data-rod]"));
    const hang = hangs[active];
    const s = getComputedStyle(root);
    const num = (/** @type {string} */ v) => parseFloat(s.getPropertyValue(v));
    const w = root.clientWidth;
    const cw = w / 100;
    const side = num("--dir") || 1;
    const lead = num("--lead");
    const box = root.getBoundingClientRect();
    const text = items[active].querySelector("[data-tag] > *")?.getBoundingClientRect() ?? box;
    return {
      w, h: root.clientHeight, dir: side,
      xa: (side < 0 ? 100 - lead : lead) * cw, ya: rod.offsetTop + rod.offsetHeight / 2,
      gw: hang.offsetWidth, gh: hang.offsetHeight, rod: rod.offsetHeight / 2, taper: 0.42,
      run: num("--run") * cw, slope: num("--slope"), before: (lead + 4) * cw, far: num("--run") * 0.62 * cw,
      shop: [text.left - box.left, 0, text.right - box.left, text.bottom - box.top],
    };
  }

  // ---- real cloth, where the device can ----
  let near = false;
  let hanging = false;
  let refused = false;
  async function rehang() {
    if (stage || hanging || refused || !near || motion.matches || photos.length !== count) return;
    if (/** @type {any} */ (navigator).connection?.saveData) return;
    hanging = true;
    faceFront(); // the cloth is made from the pictures on the page
    const { hangCloth } = await import("./cloth.js");
    const made = near ? await hangCloth(root, photos, layout, kick) : null;
    hanging = false;
    if (!made) {
      refused = near;
      flips.forEach((f, i) => f.away && swing(i));
      return;
    }
    if (!near) return made.stop();
    stage = made;
    slow = 0;
    day = 0;
    draw(0);
    root.toggleAttribute("data-cloth", true);
    flips.forEach((f, i) => f.away && swing(i));
    fetchSoon();
    if (opening) bodies.forEach((b, i) => b.push({ sway: 9 / (1 + i * 0.4), pitch: 34 / (1 + i * 0.3) })); // just hung: it settles
    kick();
  }
  /** @param {boolean} [forGood] */
  function unhang(forGood = false) {
    if (!forGood) faceFront(true); // out of sight, it is hung the right way again
    if (stage) place();
    stage?.stop();
    stage = null;
    refused ||= forGood;
    if (!forGood) return;
    // seen as it happens: the side you asked for stays, as the CSS rail shows it
    backs.clear();
    flips.forEach((f, i) => {
      f.behind = -1;
      if (f.away) swing(i);
    });
  }
  const watch = new IntersectionObserver(
    ([e]) => {
      near = e.isIntersecting;
      if (near) {
        scrollY = window.scrollY;
        rehang();
        kick();
      } else unhang();
    },
    { rootMargin: "35% 0px" },
  );
  const onMotion = () => (motion.matches ? unhang() : rehang());

  /** Controls and the tag keep their own clicks and text selection. @param {EventTarget | null} t */
  const own = (t) => Boolean(/** @type {Element | null} */ (t)?.closest?.("[data-tag], [data-controls], [data-sides]"));

  /** @param {PointerEvent} e */
  function onDown(e) {
    dragged = false;
    dir = Number(getComputedStyle(root).getPropertyValue("--dir")) || 1;
    if (e.button !== 0 || !e.isPrimary || own(e.target)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: target, pos: rail.x, on: false, step: Math.min(260, Math.max(110, root.clientWidth * 0.24)) };
  }
  /** @param {PointerEvent} e */
  function onMove(e) {
    if (e.pointerType === "mouse" && !drag && !motion.matches) {
      const box = root.getBoundingClientRect();
      const side = Number(getComputedStyle(root).getPropertyValue("--dir")) || 1;
      const from = (e.clientX - box.left) / box.width - 0.5;
      lean.want = own(e.target) ? 0 : from * 22 * side;
      eye.want = from * -2 * side;
      // brushing past the one in front
      if (hangs[active].contains(/** @type {Node} */ (e.target))) bodies[active].push({ sway: e.movementX * 0.22 * side, pitch: e.movementY * -0.5, twist: e.movementX * 0.9 * side });
      kick();
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy)) return;
      drag.on = true;
      dragged = true;
      drag.x = e.clientX; // start from here: no jump
      drag.pos = rail.x;
      root.setPointerCapture(e.pointerId);
      root.toggleAttribute("data-dragging", true);
      kick();
      return;
    }
    drag.pos -= (dx * dir) / drag.step;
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
    const to = settle(rail.x, e.type === "pointerup" ? rail.v : 0, was.from, count);
    target = to;
    active = -1; // announce even if the tag already changed under the finger
    go(to);
  }
  /** @param {MouseEvent} e */
  function onClick(e) {
    const el = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-hang]"));
    const i = el ? hangs.indexOf(el) : -1;
    if (dragged && !own(e.target)) {
      e.preventDefault();
      dragged = false;
      return;
    }
    if (i >= 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      if (i !== active) {
        e.preventDefault();
        go(i);
      } else {
        unhang(); // it is coming with you: the same picture as an <img>, for the browser to carry over
        window.setTimeout(rehang, 4000); // unless the page never came
      }
    }
    const side = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-side-button]"));
    if (side) turnTo(active, side.dataset.sideButton === "back");
    const knot = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-knot]"));
    if (knot) go(knots.indexOf(knot));
  }
  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const to = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: count - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const onHang = hangs.includes(/** @type {HTMLElement} */ (document.activeElement));
    go(to);
    if (onHang) hangs[active].focus({ preventScroll: true });
  }
  /** Sideways trackpad scroll moves the rail; vertical scroll is never touched. @param {WheelEvent} e */
  function onWheel(e) {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey) return;
    e.preventDefault();
    dir = Number(getComputedStyle(root).getPropertyValue("--dir")) || 1;
    const px = (e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX) * dir;
    target = Math.min(count - 1, Math.max(0, target + px / 320));
    setActive(Math.round(target));
    kick();
    clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(() => {
      const to = Math.round(target);
      active = -1;
      go(to);
    }, 140);
  }
  /** @param {PointerEvent} e */
  function onOver(e) {
    if (e.pointerType !== "mouse" || drag?.on) return;
    const el = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-hang]"));
    const i = el ? hangs.indexOf(el) : -1;
    if (i === hover) return;
    hover = i;
    kick();
  }
  const onLeave = () => {
    hover = -1;
    lean.want = 0;
    eye.want = 0;
    kick();
  };
  /** Past the rail, the page scrolls: the clothes answer. */
  const onScroll = () => {
    if (near && !motion.matches) kick();
  };
  /** A size came off this rail and into the bag. */
  let picked = getEngineState().picked;
  const unpick = subscribeEngine(() => {
    const now = getEngineState().picked;
    if (now === picked) return;
    picked = now;
    const i = items.findIndex((li) => li.dataset.slug === now?.split("#")[0]);
    if (i < 0 || motion.matches) return;
    bodies[i].push({ pitch: 85, sway: 14 });
    kick();
  });
  const onPrev = () => go(active - 1);
  const onNext = () => go(active + 1);
  const noNativeDrag = (/** @type {Event} */ e) => e.preventDefault();

  hangs.forEach((h, j) => (h.tabIndex = j === active ? 0 : -1));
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
  root.addEventListener("pointerover", onOver);
  root.addEventListener("pointerleave", onLeave);
  root.addEventListener("dragstart", noNativeDrag);
  prev?.addEventListener("click", onPrev);
  next?.addEventListener("click", onNext);

  return () => {
    near = false;
    unpick();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("load", fetchSoon);
    watch.disconnect();
    motion.removeEventListener("change", onMotion);
    unhang();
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
    root.removeEventListener("pointerover", onOver);
    root.removeEventListener("pointerleave", onLeave);
    root.removeEventListener("dragstart", noNativeDrag);
    prev?.removeEventListener("click", onPrev);
    next?.removeEventListener("click", onNext);
  };
}
