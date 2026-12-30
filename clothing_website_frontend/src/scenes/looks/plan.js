/**
 * The line of people a store opens with (ADR 0042), as plain numbers. One set for both
 * drawings: the page's own CSS 3D, there from the first paint, and the WebGL one
 * (looks-gl.js) over it. Metres and degrees; x = right, y = up from the floor,
 * z = towards you, 0 where the person in front stands.
 */

/** Where you stand: low, as at the end of a runway, so whoever comes near grows tall. */
export const EYE = Object.freeze({ y: 0.52, away: 5.6 });

/** A person's photo: the frame of scripts/samples/worn.py, everybody 1.78 m from floor to hair. */
export const FRAME = Object.freeze({ w: 1.448, h: 1.87, floor: 0.036 });

/**
 * The sun behind whoever is in front, between the far hills and the near ones: its middle and
 * its size as they are seen, in metres where that person stands; and how far it sets while the next one walks up.
 */
export const SUN = Object.freeze({ z: -19, y: 1.16, r: 0.8, sets: 1.15, share: 0.5 });

/** The hills are this much wider than the screen, so there is hill to lean into. */
export const WIDE = 1.76;

/** The hills behind: how far, how high above the eye's level, and how much of the clothes' colour. */
export const HILLS = Object.freeze([
  { z: -22, high: 5.4, rough: 1.5, share: 0.36, seed: 11 },
  { z: -16, high: 2.9, rough: 0.9, share: 0.46, seed: 5 },
  { z: -11, high: 1.1, rough: 0.42, share: 0.58, seed: 23 },
]);

/** Fewer people than this are no line. More than this are never seen at once. */
export const LINE = Object.freeze({ least: 5, most: 9 });

/** Where the line stands, person by person from the front: a wedge that opens towards you. */
const PLACES = Object.freeze([
  { x: 0, z: 0 },
  { x: 1.3, z: -1.5 },
  { x: 2.75, z: -3.1 },
  { x: 4.7, z: -4.9 },
  { x: 7.2, z: -6.6 },
]);
/** Those at the sides turn a little towards the middle. */
const TURN = 16;

const clamp = (/** @type {number} */ x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const ease = (/** @type {number} */ t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};

/**
 * How many places person `i` is from the front when `at` is in front. The line has no end.
 * @param {number} i @param {number} at may lie between two @param {number} n
 * @returns {number} −n/2 … n/2, below 0 = to the left
 */
export function placeOf(i, at, n) {
  const d = (((i - at) % n) + n) % n;
  return d > n / 2 ? d - n : d;
}

/** One way through four numbers, without a corner at any of them (Catmull–Rom). */
const through = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c, /** @type {number} */ d, /** @type {number} */ t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/**
 * Where a person stands.
 * @param {number} d places from the front (placeOf)
 * @param {number} n how many there are
 * @returns {{ x: number, z: number, turn: number, alpha: number }} alpha = 0 while they go round the end, out of sight
 */
export function standAt(d, n) {
  const a = Math.abs(d);
  const side = Math.sign(d);
  const k = Math.min(PLACES.length - 2, Math.floor(a));
  const t = a - k;
  const at = (/** @type {number} */ i) => (i < 0 ? { x: -PLACES[1].x, z: PLACES[1].z } : PLACES[Math.min(PLACES.length - 1, i)]);
  const [p, q, r, s] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
  return {
    x: side * through(p.x, q.x, r.x, s.x, t) + 0,
    z: Math.min(0, through(p.z, q.z, r.z, s.z, t)) + 0,
    turn: -side * TURN * ease(a) + 0,
    alpha: clamp((n / 2 - a) * 4),
  };
}

/**
 * A step's rise and roll while the line moves: two steps to a place, flat again on arrival.
 * @param {number} at where the line is @param {number} speed places a second
 * @param {number} i the person, so they don't march
 * @returns {{ up: number, roll: number }} metres, degrees
 */
export function stride(at, speed, i) {
  const go = clamp(Math.abs(speed) * 0.9);
  const phase = (at * 2 + i * 0.37) * Math.PI;
  return { up: Math.abs(Math.sin(phase)) * 0.032 * go, roll: Math.sin(phase) * 1.1 * go };
}

/**
 * The sun while the next one walks up: it sets behind the hills and rises in the new colour.
 * @param {number} go 0–1, how far the walk is
 * @returns {{ down: number, share: number }} metres as seen, how much of the new colour
 */
export const dusk = (go) => ({ down: Math.sin(clamp(go) * Math.PI) ** 2 * SUN.sets, share: ease(clamp(go) * 3 - 1) });

/**
 * Where the words stand beside the line, only one of those who have gone by is still in sight.
 * @param {number} d places from the front
 * @returns {number} 0–1
 */
export const besideWords = (d) => clamp((1.36 + d) * 4);

/**
 * A line of hills, the same every time.
 * @param {number} seed @param {number} points
 * @returns {number[]} heights 0–1
 */
export function ridge(seed, points) {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const waves = Array.from({ length: 6 }, (_, k) => ({ f: 1.7 * 1.9 ** k, p: r() * Math.PI * 2, a: 0.56 ** k }));
  const raw = Array.from({ length: points }, (_, i) => {
    const x = (i / (points - 1)) * Math.PI;
    // folded waves have sharp tops and round feet, as hills do
    return waves.reduce((sum, w) => sum + w.a * (1 - Math.abs(Math.sin(x * w.f + w.p))), 0);
  });
  const [lo, hi] = [Math.min(...raw), Math.max(...raw)];
  return raw.map((v) => (v - lo) / (hi - lo));
}

/** @param {string} hex #rrggbb @returns {[number, number, number]} 0–1 */
export const rgb = (hex) => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
/** `share` of b in a, as CSS color-mix(in srgb) does it. @param {number[]} a @param {number[]} b @param {number} share @returns {[number, number, number]} */
export const mix = (a, b, share) => /** @type {any} */ (a.map((v, i) => v + (b[i] - v) * share));

const luminance = (/** @type {number[]} */ c) => {
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** @param {number[]} a @param {number[]} b */
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** How much of the clothes' colour is in the room. */
export const ROOM = 0.26;

/**
 * The colour a piece gives its room: its own, a little darker if it must be, so the
 * room is seen to be coloured and still can be read on; or lighter for black clothes, so the room isn't grey.
 * @param {string} hex the piece's colour @param {string} ground @param {string} ink
 * @returns {string} rgb() for CSS
 */
export function toneOf(hex, ground, ink) {
  let c = rgb(hex);
  for (let i = 0; i < 24 && contrast(c, mix(rgb(ground), c, ROOM)) < 3.2; i++) c = mix(c, rgb(ink), 0.08);
  return `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`;
}
