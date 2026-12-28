/**
 * The Rack's maths (ADR 0022), as plain numbers: where a garment hangs on the
 * rail, how the rail moves, and how cloth sways. No DOM here, so the server
 * renders the first frame from it and the tests check it.
 *
 * The rail runs away from the viewer. A garment's `offset` is its index minus
 * the rail's position (0 = in front). Depth gives one perspective scale, and
 * the CSS places x and y from that scale, so every hook lands on one straight
 * rod at any screen size.
 */

/** Depth of the first gap, of each later gap, and of a garment leaving to the front. */
const DEPTH = Object.freeze({ first: 0.39, next: 0.135, front: 0.3 });

/** Garments face you in front and hang side-on in the queue (degrees). */
export const TURN = Object.freeze({ queue: 52, front: -18 });

/** Cloth never swings further than this (degrees): weight, not a cartoon. */
export const MAX_SWAY = 3.5;

const clamp = (/** @type {number} */ x, /** @type {number} */ a, /** @type {number} */ b) => Math.min(b, Math.max(a, x));
const smooth = (/** @type {number} */ x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const r4 = (/** @type {number} */ x) => Math.round(x * 10000) / 10000 + 0; // + 0: never -0

/**
 * Where a garment hangs.
 * @param {number} offset index − rail position; fractions while moving
 * @returns {{ s: number, turn: number, alpha: number, z: number }}
 *   s = perspective scale (1 in front), turn in degrees, alpha 0–1 (only a
 *   garment leaving to the front fades), z = stacking order (nearer is higher)
 */
export function slot(offset) {
  const depth = offset <= 0 ? offset * DEPTH.front : Math.min(offset, 1) * DEPTH.first + Math.max(0, offset - 1) * DEPTH.next;
  return {
    s: r4(1 / (1 + Math.max(depth, -0.6))),
    turn: r4(offset <= 0 ? clamp(-offset, 0, 1) * TURN.front : smooth(offset) * TURN.queue),
    alpha: r4(offset >= -0.2 ? 1 : 1 - smooth((-offset - 0.2) / 0.6)),
    z: 100 - Math.round(offset * 4),
  };
}

/**
 * One step of a damped spring.
 * @param {{ x: number, v: number }} state moved in place
 * @param {number} target
 * @param {number} k stiffness
 * @param {number} c damping (critical = 2√k)
 * @param {number} dt seconds
 */
export function spring(state, target, k, c, dt) {
  const n = Math.max(1, Math.ceil(dt * 240));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    state.v += (-k * (state.x - target) - c * state.v) * h;
    state.x += state.v * h;
  }
}

/** The rail glides and stops dead (critically damped); cloth swings about twice, then rests. */
export const RAIL_SPRING = Object.freeze({ k: 110, c: 2 * Math.sqrt(110) });
export const CLOTH_SPRING = Object.freeze({ k: 90, c: 6.4 });

/** The hem follows the shoulders late (ADR 0024), and wrings when the garment turns. */
export const HEM_SPRING = Object.freeze({ k: 46, c: 5 });
export const TWIST_SPRING = Object.freeze({ k: 60, c: 6 });
/** The last of the hem follows the hem, later still: that is what makes a wave instead of a tilt (ADR 0026). */
export const TAIL_SPRING = Object.freeze({ k: 36, c: 5.2 });
/** Swinging towards you and away, and the hem's own share of it. */
export const PITCH_SPRING = Object.freeze({ k: 58, c: 5.6 });
export const FLARE_SPRING = Object.freeze({ k: 34, c: 5.2 });

/** The air of someone walking past never lifts cloth further than this (degrees). */
export const MAX_WIND = 17;

/**
 * Scrolling is walking past the rail: the air you move swings the clothes away
 * from you going down the page and towards you coming back (degrees).
 * @param {number} speed scroll speed, screens per second (down = +)
 */
export function wind(speed) {
  return clamp(speed * -9, -MAX_WIND, MAX_WIND);
}

/**
 * How far down the rail the clothes still are while their rail comes into view:
 * they glide forward and turn to face you as you arrive (pieces, 0 = arrived).
 * @param {number} top the rail's top edge, in screens from the top of the window
 */
export function arriving(top) {
  return r4(1.6 * (1 - smooth((1 - top) / 0.8)));
}

/**
 * The rail seen from where you stand: below your eyes it runs up towards the
 * horizon, above them it runs down (degrees added to the resting slope).
 * @param {number} middle the rail's middle, in screens from the middle of the window (below = +)
 */
export function tilt(middle) {
  return clamp(middle, -1, 1) * -5.5;
}

/**
 * How far the hem stays behind while its hanger turns (degrees).
 * @param {number} rate degrees per second
 */
export function wring(rate) {
  return clamp(-rate * 0.07, -16, 16);
}

/**
 * The angle cloth trails at while its hook moves sideways.
 * @param {number} speed hook speed, stage widths per second (right = +)
 */
export function trail(speed) {
  return clamp(speed * 7, -MAX_SWAY, MAX_SWAY);
}

/**
 * The piece a released drag lands on: the nearest, plus where the flick was
 * heading. At most three pieces on from where the drag began.
 * @param {number} pos @param {number} velocity pieces per second
 * @param {number} from index the drag began at @param {number} n pieces on the rail
 */
export function settle(pos, velocity, from, n) {
  const aimed = Math.round(pos + clamp(velocity, -14, 14) * 0.16);
  return clamp(clamp(aimed, from - 3, from + 3), 0, n - 1);
}

/**
 * Past either end the rail resists instead of running off.
 * @param {number} pos @param {number} n
 */
export function resist(pos, n) {
  if (pos < 0) return -0.35 * (1 - Math.exp(pos));
  const over = pos - (n - 1);
  return over > 0 ? n - 1 + 0.35 * (1 - Math.exp(-over)) : pos;
}
