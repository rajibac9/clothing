/**
 * The turning table's maths (ADR 0030), as plain numbers: where a thing stands
 * on the ring, how it looks from where you are, and which seat a turn lands on.
 * No DOM here, so the server renders the first frame from it and the tests check it.
 *
 * Things stand round a circle, the one in front stepped out to radius R; you stand in front of it, a little
 * above. Everything on the table top shares one perspective: a point `Z` behind
 * the front seat has the scale s = 1 / (1 + Z / D), and stands (1 − s) × the
 * camera's height further up the picture. CSS, WebGL and the server use the
 * same few numbers, so their pictures are one picture.
 */

/** R ÷ D: how strong the perspective is. */
export const PERSPECTIVE = 1.3;
/** The table's edge, in seat radii. */
export const EDGE = 1.12;
/** The steel hoop's height, in seat radii. */
export const HOOP = 0.045;
/** The picture frame of a standing cut-out touches the table here (share of its height). */
export const FLOOR = 0.92;
/** Fewer things than this still stand this far apart: an empty table is not a wide one. */
const LEAST_SEATS = 6;
/** The thing in front steps out to the edge; the others stand this far in (seat radii). */
const INNER = 0.88;
/** Things turn towards the edge as they go round (degrees), never edge-on: a photo has one good side. */
const FACING = 30;

const clamp = (/** @type {number} */ x, /** @type {number} */ a, /** @type {number} */ b) => Math.min(b, Math.max(a, x));
const r4 = (/** @type {number} */ x) => Math.round(x * 10000) / 10000 + 0; // + 0: never -0
const mod = (/** @type {number} */ a, /** @type {number} */ n) => ((a % n) + n) % n;

/** @param {number} n things on the table */
export const seatsFor = (n) => Math.max(n, LEAST_SEATS);

/**
 * How the round table top looks: an ellipse, as shares of R (a, half its width)
 * and of the camera's height (front, below the front seat; back, above it).
 */
export const DISC = (() => {
  const D = 1 / PERSPECTIVE;
  const front = 1 / (1 + (1 - EDGE) / D) - 1;
  const back = 1 - 1 / (1 + (1 + EDGE) / D);
  return Object.freeze({ a: r4((D * EDGE) / Math.sqrt((D + 1) ** 2 - EDGE ** 2)), front: r4(front), back: r4(back) });
})();

/** Where the three wires meet the edge: they hold the hoop, and the table turns inside it. Shares of R; s = scale. */
export const WIRES = Object.freeze(
  [-72, 72, 180].map((deg) => {
    const t = (deg * Math.PI) / 180;
    const s = 1 / (1 + PERSPECTIVE * (1 - EDGE * Math.cos(t)));
    return Object.freeze({ x: r4(EDGE * Math.sin(t) * s), s: r4(s) });
  }),
);

/**
 * How far a thing is from the front, the short way round.
 * @param {number} i its place @param {number} at what is in front (fractions while turning) @param {number} seats
 */
export function offsetOf(i, at, seats) {
  return mod(i - at + seats / 2, seats) - seats / 2;
}

/**
 * Where a thing stands.
 * @param {number} offset seats from the front, + to the right @param {number} seats
 * @returns {{ s: number, sx: number, turn: number, z: number }}
 *   s = scale (1 in front), sx = sideways place in R (perspective included), turn in degrees, z = stacking order
 */
export function seat(offset, seats) {
  const t = (offset / seats) * 2 * Math.PI;
  const near = Math.min(1, Math.abs(offset));
  const r = 1 - (1 - INNER) * near * near * (3 - 2 * near);
  const s = 1 / (1 + PERSPECTIVE * (1 - r * Math.cos(t)));
  return { s: r4(s), sx: r4(r * Math.sin(t) * s), turn: r4(Math.sin(t) * FACING), z: Math.round(s * 100) };
}

/**
 * The turn that brings thing i to the front from here, the short way round.
 * @param {number} i @param {number} at @param {number} seats
 */
export function towards(i, at, seats) {
  return i + seats * Math.round((at - i) / seats);
}

/**
 * Where a released turn comes to rest: the nearest thing, plus where the flick
 * was heading, at most three on. A third of a seat is enough to mean the next one. Empty seats are passed over.
 * @param {number} at @param {number} velocity seats per second @param {number} from where the turn began
 * @param {number} n things on the table @param {number} seats
 */
export function settleSeat(at, velocity, from, n, seats) {
  const aimed = clamp(Math.round(at + clamp(velocity, -14, 14) * 0.16 + clamp(at - from, -0.2, 0.2)), from - 3, from + 3);
  const i = mod(aimed, seats);
  if (i < n) return aimed;
  return aimed + (seats - i <= i - (n - 1) ? seats - i : n - 1 - i);
}

/** Which thing is in front. @param {number} at @param {number} n @param {number} seats */
export function frontOf(at, n, seats) {
  const i = mod(Math.round(at), seats);
  return i < n ? i : seats - i <= i - (n - 1) ? 0 : n - 1;
}
