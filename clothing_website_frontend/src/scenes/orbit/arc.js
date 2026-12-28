/**
 * The shoe wheel's maths (ADR 0031), as plain numbers: where a shoe stands on
 * the big circle, how large and how tilted, and how the ridged wheel under your
 * finger looks. Measured from the founder's reference video on its 1440 × 916
 * picture; one unit here is one of its pixels, and Orbit.module.css says how big
 * a unit is on this screen. No DOM, so the server renders the first frame from it.
 */

/** The circle the shoes stand on, and the fainter one inside it. */
export const RADIUS = 831;
export const INNER = 700;
/** From one shoe to the next, round the circle (degrees). */
const STEP = 20.7;
/** The shoe in focus stands this far left of the circle's top (degrees). */
const FOCUS = 33.4;
/** A shoe leans with the circle, half as much as the circle itself turns (degrees a step). */
const LEAN = 10.7;
/** One step turns the ridged wheel by a third of its radius: a sixth of its width under your finger. */
export const DRAG_STEPS = 6;
/** Ridges on the half of the wheel you can see. */
export const RIDGES = 24;

const rad = (/** @type {number} */ deg) => (deg * Math.PI) / 180;
const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100 + 0; // + 0: never -0
const at = (/** @type {number} */ deg) => ({ x: -RADIUS * Math.sin(rad(deg)), y: -RADIUS * Math.cos(rad(deg)) });
const FRONT = at(FOCUS);

/** The circle's middle, from the shoe in focus (units). */
export const CENTRE = Object.freeze({ x: r2(-FRONT.x), y: r2(-FRONT.y) });

/** Size by distance from the focus: 1, 0.64, 0.30, 0.08, gone. @param {number} away steps, 0 or more */
function sizeAt(away) {
  if (away <= 1) return 1 - 0.36 * away ** 1.35;
  if (away <= 2) return 0.64 - 0.34 * (away - 1);
  return Math.max(0, 0.3 - 0.22 * (away - 2));
}

/**
 * Where a shoe is.
 * @param {number} offset steps from the focus: + is still to come (down the circle, left), − has gone by (over the top, right)
 * @returns {{ x: number, y: number, s: number, lean: number, z: number }} x, y in units from the focus; s = size; lean in degrees; z = stacking order
 */
export function stand(offset) {
  const p = at(FOCUS + STEP * offset);
  const s = sizeAt(Math.abs(offset));
  return { x: r2(p.x - FRONT.x), y: r2(p.y - FRONT.y), s: Math.round(s * 1000) / 1000, lean: r2(-LEAN * offset), z: Math.round(s * 100) };
}

/**
 * The ridges of the wheel, seen from the side: crowded at the ends, wide in the middle.
 * @param {number} turned what is in focus, in steps (fractions while turning)
 * @returns {{ x: number, w: number }[]} x = place, −1 to 1; w = how wide the ridge looks, 0 to 1
 */
export function ridges(turned) {
  const gap = 180 / RIDGES;
  const turn = (((turned * (360 / Math.PI / DRAG_STEPS)) % gap) + gap) % gap;
  return Array.from({ length: RIDGES }, (_, i) => {
    const a = rad(-90 + turn + i * gap);
    return { x: Math.round(Math.sin(a) * 1000) / 1000, w: Math.round(Math.cos(a) * 1000) / 1000 };
  });
}
