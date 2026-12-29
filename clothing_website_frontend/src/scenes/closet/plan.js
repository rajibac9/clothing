/**
 * The closet's measurements and the way things move in it (ADR 0041). One set of
 * numbers for both drawings: the page's own CSS 3D, there from the first paint,
 * and the lit one (closet-gl.js) that takes its place. Metres and degrees;
 * x = right, y = up from the floor, z = towards you, 0 at the front of the shell.
 */

/** The shell. */
export const SHELL = Object.freeze({
  w: 1.72, h: 2.3, d: 0.74,
  board: 0.045, // how thick its boards are
  plinth: 0.1, // it stands on this
  crown: 0.17, // the carved band over the doors
  shelf: 1.88, // hats and bags stand here
  rod: 1.78, // the steel bar the clothes hang on
  rodAt: -0.36, // and how deep
});

/** One door: half the front, hinged at the side. */
export const DOOR = Object.freeze({
  w: SHELL.w / 2,
  h: SHELL.h - SHELL.plinth,
  frame: 0.075, // the plain wood round the lattice
  panel: 0.42, // the closed panel at the foot
  open: 101, // degrees, once it has swung
  strip: 0.017, // a lattice strip's width
  gap: 0.092, // from one strip to the next
});

/** Where you stand: the eye's height, how far off, and how much the closet is turned from you. */
export const EYE = Object.freeze({ y: 1.22, away: 5.2, yaw: -7, pitch: 0 });

/** A garment's photo: 4:5, its hook 6% down (scripts/samples/hang.py). */
export const PHOTO = Object.freeze({ w: 0.98, h: 1.225, hook: 0.06 });

/** How far a garment turns away when it is not the one you hold. */
export const ASIDE = 65;
/** The one you hold hangs on a short rail that pulls out towards you. */
export const PULL = 0.62;

/** At most this many hang at once: more than that is a wall of sleeves. */
export const HANGING = 7;

const clamp = (/** @type {number} */ x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const ease = (/** @type {number} */ t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};

/**
 * How many places thing `i` is from the front when `at` is in front. The bar has no end:
 * going on from the last garment brings the first.
 * @param {number} i @param {number} at may lie between two @param {number} n
 * @returns {number} −n/2 … n/2, below 0 = to the left
 */
export function placeOf(i, at, n) {
  const d = (((i - at) % n) + n) % n;
  return d > n / 2 ? d - n : d;
}

/**
 * Where a garment hangs.
 * @param {number} d places from the front (placeOf)
 * @param {number} n how many hang
 * @returns {{ x: number, z: number, turn: number, alpha: number }} metres, degrees; alpha = 0 while it goes round the end
 */
export function hangAt(d, n) {
  const a = Math.abs(d);
  const side = Math.sign(d);
  const aside = ease(a);
  return {
    x: side * (a < 1 ? 0.37 * aside : 0.37 + (a - 1) * 0.125),
    z: SHELL.rodAt + PULL * (1 - aside),
    turn: -side * ASIDE * aside,
    alpha: clamp((n / 2 - a) * 3),
  };
}

/**
 * Things standing in a row, shoes on the floor or bags on the shelf, by where their middles are.
 * @param {number} n @param {number} apart
 * @returns {number[]} metres
 */
export const row = (n, apart) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * apart);

/**
 * The strips of a lattice over a w × h panel, both ways, cut to its edges: the
 * slanting weave of a Newar window (tikijhya).
 * @param {number} w @param {number} h @param {number} gap between two strips, square across
 * @returns {{ x: number, y: number, length: number, lean: 1 | -1 }[]} middles from the panel's own; lean = 45° either way
 */
export function lattice(w, h, gap) {
  const step = gap * Math.SQRT2;
  const out = [];
  const reach = (w + h) / 2;
  const first = Math.ceil(-reach / step) * step;
  for (const lean of /** @type {const} */ ([1, -1])) {
    // the line y = lean · x + c, from side to side of the panel
    for (let c = first + step / 2; c < reach; c += step) {
      const xs = [-w / 2, w / 2, lean * (-h / 2 - c), lean * (h / 2 - c)].filter((x) => Math.abs(x) <= w / 2 + 1e-9 && Math.abs(lean * x + c) <= h / 2 + 1e-9);
      const from = Math.min(...xs);
      const to = Math.max(...xs);
      if (!(to - from > gap / 4)) continue;
      const x = (from + to) / 2;
      out.push({ x, y: lean * x + c, length: (to - from) * Math.SQRT2, lean });
    }
  }
  return out;
}
