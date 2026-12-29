/**
 * How wide a name is in the site's display face, so a shop's name can be set as large
 * as the space allows whatever the shop is called (ADR 0041). CSS can't fit text to a width.
 */

/** Advance widths at weight 600, thousandths of an em, measured in the browser. */
const WIDTHS = /** @type {Record<string, number>} */ ({
  a: 591, b: 646, c: 527, d: 646, e: 596, f: 437, g: 603, h: 633, i: 265, j: 279, k: 602, l: 266, m: 964,
  n: 633, o: 623, p: 646, q: 646, r: 447, s: 535, t: 469, u: 633, v: 588, w: 875, x: 593, y: 589, z: 544,
  A: 714, B: 702, C: 629, D: 716, E: 638, F: 611, G: 728, H: 746, I: 287, J: 486, K: 684, L: 589, M: 887,
  N: 746, O: 739, P: 673, Q: 739, R: 692, S: 632, T: 651, U: 734, V: 694, W: 972, X: 692, Y: 671, Z: 626,
  " ": 238, ".": 248, "-": 438, "&": 749, "'": 220,
});
/** Anything else, digits included: wider than most, so a guess leaves room rather than running over. */
const OTHER = 700;

/**
 * @param {string} text
 * @param {number} [spacing] letter-spacing, em
 * @returns {number} its width, em
 */
export function widthOf(text, spacing = 0) {
  const letters = [...text];
  return Math.round(letters.reduce((sum, c) => sum + (WIDTHS[c] ?? OTHER) + spacing * 1000, 0)) / 1000;
}
