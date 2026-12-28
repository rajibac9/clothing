/**
 * Pin a DOM element to four screen points with one CSS matrix3d (a 2D
 * projective transform). This is how a print stays a real <img> (ADR 0007,
 * law 4) yet hangs exactly on its frame in the 3D room as the camera moves:
 * the room projects the print's corners, this maps the element's box onto them.
 * No three.js here.
 */

/** @typedef {[number, number]} P2 */

/** @param {number[]} m 3×3 row-major */
function adj(m) {
  return [
    m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
    m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
    m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3],
  ];
}

/** @param {number[]} a @param {number[]} b */
function mul(a, b) {
  const c = Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) c[3 * i + j] += a[3 * i + k] * b[3 * k + j];
  return c;
}

/** @param {number[]} m @param {number[]} v */
function mulv(m, v) {
  return [0, 1, 2].map((i) => m[3 * i] * v[0] + m[3 * i + 1] * v[1] + m[3 * i + 2] * v[2]);
}

/** @param {P2[]} p four points */
function basis(p) {
  const m = [p[0][0], p[1][0], p[2][0], p[0][1], p[1][1], p[2][1], 1, 1, 1];
  const v = mulv(adj(m), [p[3][0], p[3][1], 1]);
  return mul(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]);
}

/**
 * The 3×3 projective map taking a w×h box's corners (TL, TR, BL, BR) to `to`.
 * @param {number} w
 * @param {number} h
 * @param {P2[]} to TL, TR, BL, BR in px
 * @returns {number[]} row-major, normalised so m[8] = 1
 */
export function boxToQuad(w, h, to) {
  const from = /** @type {P2[]} */ ([[0, 0], [w, 0], [0, h], [w, h]]);
  const m = mul(basis(to), adj(basis(from)));
  return m.map((x) => x / m[8]);
}

/**
 * CSS for an element with `transform-origin: 0 0` and size w×h.
 * @param {number} w
 * @param {number} h
 * @param {P2[]} to TL, TR, BL, BR in px
 */
export function pinTransform(w, h, to) {
  const t = boxToQuad(w, h, to);
  const r = (/** @type {number} */ x) => (Math.abs(x) < 1e-12 ? 0 : Number(x.toPrecision(8)));
  return `matrix3d(${[t[0], t[3], 0, t[6], t[1], t[4], 0, t[7], 0, 0, 1, 0, t[2], t[5], 0, t[8]].map(r).join(",")})`;
}

/**
 * Apply the 3×3 map to a point (for tests and hit checks).
 * @param {number[]} m
 * @param {P2} p
 * @returns {P2}
 */
export function applyQuad(m, p) {
  const [x, y, z] = mulv(m, [p[0], p[1], 1]);
  return [x / z, y / z];
}
