/**
 * Scenario A "The Gallery" demo (ADR 0019): the room's measurements and the
 * camera's walk, as plain numbers. No three.js here, so the server can size
 * the scroll track and the tests can check the framing without a GPU.
 *
 * Units are metres. The long wall faces +z; its plaster face is z = 0. Each
 * bay is an arched niche; its print hangs on the niche's back wall, inside a
 * thin sal-wood frame. The camera looks at the wall square-on while it holds
 * a bay (so the print is a true rectangle) and only turns a little while it
 * walks between bays ("arrive by walking, leave by cutting", A CHARTER §6).
 */

/** Room measurements (A CHARTER §3, scaled for a camera, not a floor plan). */
export const ROOM = Object.freeze({
  spacing: 3.0, // bay centre to bay centre
  recess: 0.22, // niche depth: plaster face to back wall
  frame: 0.03, // mount depth off the back wall (the print sits on the mount)
  lip: 0.012, // the frame's timber lip stands this far proud of the mount
  border: 0.028, // visible timber border
  mat: 0.085, // pale mount around the print
  printH: 1.4, // every print is the same height; width follows the photo
  printBottom: 1.0,
  openW: 1.7, // arch opening width
  sill: 0.5,
  spring: 2.65, // where the arch starts to curve
  wallH: 4.4,
  plinth: Object.freeze({ w: 0.6, h: 0.91, d: 0.2, gap: 0.35 }), // A CHARTER §3: 600 × 200 × 910 mm
  fov: (2 * Math.atan(12 / 40) * 180) / Math.PI, // 40 mm on full frame, vertical: 33.4°
});

/** The plane the prints sit on (front face of the mount). */
export const PRINT_Z = -ROOM.recess + ROOM.frame;

/** Scroll lengths, in screens. */
export const SEG = Object.freeze({ hero: 1.2, hold: 0.8, transit: 1.0, outro: 1.2 });

/** @typedef {[number, number, number]} V3 */
/** @typedef {{ pos: V3, target: V3 }} View */
/** @typedef {{ w: number, h: number }} Viewport */

const TAN = Math.tan(((ROOM.fov / 2) * Math.PI) / 180);
const clamp = (/** @type {number} */ x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const ease = (/** @type {number} */ t) => t * t * t * (t * (t * 6 - 15) + 10); // smootherstep, no overshoot
const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;
const mix3 = (/** @type {V3} */ a, /** @type {V3} */ b, /** @type {number} */ t) =>
  /** @type {V3} */ ([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]);

/**
 * Total scroll length of the walk, in screens.
 * @param {number} n bays
 */
export function units(n) {
  return n > 0 ? SEG.hero + n * SEG.hold + (n - 1) * SEG.transit + SEG.outro : 0;
}

/**
 * Where bay i's hold starts, in screens from the top of the walk.
 * @param {number} i
 */
export function holdStart(i) {
  return SEG.hero + i * (SEG.hold + SEG.transit);
}

/**
 * The scroll position (screens) where bay i is framed exactly: its snap point.
 * @param {number} i
 */
export function holdMid(i) {
  return holdStart(i) + SEG.hold / 2;
}

/** @param {number} i */
export function bayX(i) {
  return i * ROOM.spacing;
}

/**
 * Phone framing (STORYBOARD A, phone): print on top, buy panel under it.
 * @param {Viewport} v
 */
export function isPhone(v) {
  return v.w < 640 || v.w / v.h < 0.8;
}

/**
 * The phone print's shape (DESIGN_SYSTEM §4 "Wide garments"; ADR 0020).
 * At 546 px tall a 390 px phone fits 0.67 inside its 94% margin: narrower
 * photos print whole. Wider ones are height-bound: cropped to fit, never more
 * than 6% off each side, and allowed the full width when even that is too
 * wide. Photos wider than 0.80 don't hang in the Gallery (they need a hung
 * pose; the piece still sells on its own page). Desktop always prints whole.
 */
export const PHONE_PRINT = Object.freeze({ fitAspect: 0.67, maxBleed: 0.06, maxPhoto: 0.8 });

/**
 * Can this photo hang in the Gallery? (w / h ≤ 0.80, with rounding slack)
 * @param {number} aspect photo w / h
 */
export function hangs(aspect) {
  return aspect <= PHONE_PRINT.maxPhoto + 0.0005;
}

/**
 * A photo's print on a phone: the box's aspect and how much of the screen
 * width it may take (0.94, or 1 for a cropped wide photo).
 * @param {number} aspect photo w / h
 * @returns {{ aspect: number, widthCap: number }}
 */
export function phonePrint(aspect) {
  const { fitAspect, maxBleed } = PHONE_PRINT;
  if (aspect <= fitAspect) return { aspect, widthCap: 0.94 };
  const tight = aspect * (1 - 2 * maxBleed);
  return tight <= fitAspect ? { aspect: fitAspect, widthCap: 0.94 } : { aspect: tight, widthCap: 1 };
}

/**
 * Print aspects for the room's frames: the phone shape on phones.
 * @param {number[]} aspects photo w / h
 * @param {boolean} phone
 */
export function frameAspects(aspects, phone) {
  return phone ? aspects.map((a) => phonePrint(a).aspect) : aspects.slice();
}

/**
 * Print width in metres for a photo's aspect (w / h).
 * @param {number} aspect
 */
export function printW(aspect) {
  return ROOM.printH * aspect;
}

/**
 * Square-on framing for bay i. Phone: print 70% of the screen tall, top 2%,
 * centred, leaving y ≥ 72% for the dock (the print in its phone shape,
 * phonePrint). Desktop: print 72% tall, centred at
 * 62% across, leaving the left third for the wall label.
 * @param {number} i
 * @param {number} aspect photo w / h
 * @param {Viewport} v
 * @param {number} [drift] from -1 to 1: a slow dolly during the hold (0 = exact)
 * @returns {View}
 */
export function holdView(i, aspect, v, drift = 0) {
  const ar = v.w / v.h;
  const phone = isPhone(v);
  const pp = phonePrint(aspect);
  const f = phone ? Math.min(0.7, (pp.widthCap * ar) / pp.aspect) : Math.min(0.72, (0.46 * ar) / aspect);
  const cx = phone ? 0.5 : 0.62;
  const cy = phone ? 0.02 + f / 2 : 0.47;
  const d = (ROOM.printH / (2 * f * TAN)) * (1 + 0.025 * drift);
  const x = bayX(i) - (2 * cx - 1) * d * TAN * ar;
  const y = ROOM.printBottom + ROOM.printH / 2 - (1 - 2 * cy) * d * TAN;
  return { pos: [x, y, PRINT_Z + d], target: [x, y, PRINT_Z] };
}

/**
 * The opening shot: standing back at the hall's near end, looking down the wall.
 * @param {Viewport} v
 * @returns {View}
 */
export function heroView(v) {
  if (isPhone(v)) {
    // square-on to the first niche, its arch inside the opening arch window
    return { pos: [bayX(0), 0.8, PRINT_Z + 12], target: [bayX(0), 0.8, PRINT_Z] };
  }
  return { pos: [bayX(0) - 2.6, 1.55, PRINT_Z + 7.5], target: [bayX(0) + 2.4, 1.75, PRINT_Z] };
}

/**
 * How side-on a print may be seen before the niche's timber ring would cover
 * its edge (the DOM print is always drawn on top, so it must hide first).
 * Returns the cosine of that angle: show the print while facing ≥ this.
 * @param {number} aspect photo w / h
 */
export function facingLimit(aspect) {
  const margin = ROOM.openW / 2 - printW(aspect) / 2; // opening edge to print edge
  const depth = ROOM.recess - ROOM.frame + 0.045; // ring front to print plane
  return Math.cos(Math.atan2(Math.max(0.01, margin), depth));
}

/**
 * The closing shot: the whole wall, square-on (capped so a phone still sees bays).
 * @param {number} n
 * @param {Viewport} v
 * @returns {View}
 */
export function outroView(n, v) {
  const mid = bayX(n - 1) / 2;
  const need = bayX(n - 1) + 2.4;
  const d = Math.min(22, Math.max(6, need / (2 * TAN * (v.w / v.h))));
  return { pos: [mid, 1.95, PRINT_Z + d], target: [mid, 1.95, PRINT_Z] };
}

/**
 * Sample the walk at scroll position s (screens).
 * - view: camera position and look-at target
 * - active: the bay whose wall label is shown (−1 = none)
 * - hero: 0–1 visibility of the opening type (gone by s = 0.35)
 * - open: 0–1, the arch window onto the room opening to full screen; it
 *   starts widening toward the type only once the type has gone, so type is
 *   never laid over the room or a print (law 4)
 * - close: 0–1, the room closing back into an arch at the end
 * - outro: 0–1 visibility of the closing line (under the closed arch)
 * Reduced motion: no camera travel; the walk cuts between framings.
 * @param {number} s
 * @param {{ aspects: number[], view: Viewport, reduced?: boolean }} o
 * @returns {{ view: View, active: number, hero: number, open: number, close: number, outro: number }}
 */
export function sample(s, { aspects, view, reduced = false }) {
  const n = aspects.length;
  const total = units(n);
  s = clamp(s, 0, total);
  const outroAt = total - SEG.outro;
  const step = (/** @type {number} */ x) => (reduced ? (x < 0.5 ? 0 : 1) : ease(clamp(x)));
  const hero = reduced ? (s < SEG.hero / 2 ? 1 : 0) : clamp(1 - s / 0.35);
  const open = step((s - 0.15) / (SEG.hero - 0.15));
  const close = step((s - outroAt) / (SEG.outro * 0.8));
  const outro = reduced ? close : clamp((close - 0.6) / 0.4);
  const hold = (/** @type {number} */ i, /** @type {number} */ drift = 0) => holdView(i, aspects[i], view, drift);

  let active = -1;
  // the label shows only while its bay is framed, so it never sits over a
  // neighbouring print while the camera is moving
  for (let i = 0; i < n; i++) {
    if (s >= holdStart(i) - 0.04 && s <= holdStart(i) + SEG.hold + 0.04) active = i;
  }

  /** @type {View} */
  let cam;
  if (s < SEG.hero) {
    const t = s / SEG.hero;
    cam = reduced ? (t < 0.5 ? heroView(view) : hold(0)) : lerpView(heroView(view), hold(0, 1), ease(t));
  } else if (s >= outroAt) {
    const t = (s - outroAt) / SEG.outro;
    cam = reduced ? (t < 0.5 ? hold(n - 1) : outroView(n, view)) : lerpView(hold(n - 1, -1), outroView(n, view), ease(t));
  } else {
    const k = s - SEG.hero;
    const span = SEG.hold + SEG.transit;
    const i = Math.min(n - 1, Math.floor(k / span));
    const r = k - i * span;
    if (r < SEG.hold) {
      cam = hold(i, reduced ? 0 : 1 - (2 * r) / SEG.hold);
    } else {
      const t = (r - SEG.hold) / SEG.transit;
      if (reduced) cam = t < 0.5 ? hold(i) : hold(i + 1);
      else {
        const e = ease(t);
        const a = hold(i, -1);
        const b = hold(i + 1, 1);
        const pull = Math.sin(Math.PI * e);
        cam = lerpView(a, b, e);
        cam.pos[2] += 1.4 * pull; // step back from the wall while walking
        cam.target[0] += 0.5 * pull; // and look a little ahead
      }
    }
  }
  return { view: cam, active, hero, open, close, outro };
}

/** @typedef {{ t: number, r: number, b: number, l: number, round: number }} Window */

/**
 * The arch window onto the room, in px insets from the viewport edges (for
 * CSS clip-path: inset(t r b l round R R 0 0)). Opening: a tall arch on the
 * right (desktop) or the top (phone), beside the type. Closing: a centred
 * arch above the closing line. In between: the whole screen.
 * @param {Viewport} v
 * @param {number} open 0–1
 * @param {number} close 0–1
 * @returns {Window}
 */
export function archWindow(v, open, close) {
  const phone = isPhone(v);
  const { w, h } = v;
  /** @type {Window} */
  const full = { t: 0, r: 0, b: 0, l: 0, round: 0 };
  const arch = (/** @type {number} */ t, /** @type {number} */ r, /** @type {number} */ b, /** @type {number} */ l) => ({
    t, r, b, l, round: (w - r - l) / 2,
  });
  const first = phone ? arch(0.07 * h, 0.08 * w, 0.43 * h, 0.08 * w) : arch(0.09 * h, 0.07 * w, 0.07 * h, 0.5 * w);
  const last = phone ? arch(0.07 * h, 0.1 * w, 0.4 * h, 0.1 * w) : arch(0.07 * h, 0.3 * w, 0.3 * h, 0.3 * w);
  const mixW = (/** @type {Window} */ a, /** @type {Window} */ b, /** @type {number} */ t) => ({
    t: mix(a.t, b.t, t), r: mix(a.r, b.r, t), b: mix(a.b, b.b, t), l: mix(a.l, b.l, t), round: mix(a.round, b.round, t),
  });
  return close > 0 ? mixW(full, last, close) : mixW(first, full, open);
}

/**
 * @param {View} a
 * @param {View} b
 * @param {number} t
 * @returns {View}
 */
function lerpView(a, b, t) {
  return { pos: mix3(a.pos, b.pos, t), target: mix3(a.target, b.target, t) };
}
