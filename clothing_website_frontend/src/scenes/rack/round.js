/**
 * Turning a garment right round (ADR 0028, 0029): its front and its back are two
 * photographs that meet at the side seams. Shared by the piece page
 * (hang-one.js) and the rail (run-rail.js).
 */

/** Half a turn, no overshoot. */
export const ROUND_SPRING = Object.freeze({ k: 34, c: 2 * Math.sqrt(34) });

/** An angle as −180…180. @param {number} a */
export const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/** Is the back the side you see? @param {number} opened degrees turned from its front */
export const backShows = (opened) => Math.abs(wrap(opened)) > 90;

/**
 * Where a garment's side seams are, from the middle (0) to the photo's edge (1): the narrow part of its body, so
 * its front and back meet there and nobody sees between them.
 * @param {HTMLImageElement} img
 */
export function seamOf(img) {
  const c = Object.assign(document.createElement("canvas"), { width: 40, height: 50 }).getContext("2d", { willReadFrequently: true });
  if (!c) return 0.5;
  c.drawImage(img, 0, 0, 40, 50);
  const { data } = c.getImageData(0, 0, 40, 50);
  const half = [];
  for (let y = 16; y < 44; y++) {
    let n = 0;
    for (let x = 0; x < 40; x++) if (data[(y * 40 + x) * 4 + 3] > 128) n++;
    if (n) half.push(n / 40);
  }
  half.sort((a, b) => a - b);
  return Math.min(0.8, Math.max(0.2, half[Math.floor(half.length / 5)] ?? 0.5));
}

/**
 * The garment as the stage draws it: one side, or both while the seam is towards you.
 * @template {{ turn: number }} P
 * @param {P} pose
 * @param {number} angle where its front faces, degrees @param {number} opened how much of that is turning round
 * @param {{ front: number, back: number, seam: number }} is its two photos on the stage, and its side seam
 */
export function bothSides(pose, angle, opened, { front, back, seam }) {
  const deep = Math.sin((opened * Math.PI) / 180) ** 2;
  const both = [front, back].map((photo, i) => ({ ...pose, photo, deep, seam, turn: wrap(angle - i * 180) }));
  if (Math.abs(both[0].turn) < 90) both.reverse(); // the side facing you last, over the other
  return Math.abs(both[0].turn) > 125 ? [both[1]] : [{ ...both[0], far: true }, both[1]];
}
