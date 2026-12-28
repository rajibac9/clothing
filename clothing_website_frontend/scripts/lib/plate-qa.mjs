/**
 * Plate QA (BIBLE §5), on raw pixels so it is testable without files:
 *
 * - saturation: every cell of a 7×7 grid (≈ 2% of the frame each, the
 *   Bible's "clusters > 2% of frame") has a mean colour with HSV saturation
 *   ≤ 12% (interiors, street, near layer) or ≤ 25% (sky/valley, P5);
 * - station walls (P3, P4, P4B): median L* 62–78 and median b* +2…+6
 *   (warm-neutral, never cool);
 * - no pure white (L* > 95) or pure black (L* < 8) over more than 1% of
 *   the frame, outside exempt rectangles (the shutter-box shadow).
 * Transparent pixels (alpha < 128) are ignored: P2 and P6 are layers.
 */

/** @typedef {{ width: number, height: number, channels: 3 | 4, data: Uint8Array | Uint8ClampedArray | Buffer }} Raw */
/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ check: string, value: number, limit: string, pass: boolean }} QaResult */

/** BIBLE §5 caps. */
export const CAPS = Object.freeze({
  satInterior: 0.12,
  satSky: 0.25,
  wallL: [62, 78],
  wallB: [2, 6],
  white: 95,
  black: 8,
  extremeShare: 0.01,
  grid: 7,
});

/** Plates whose caps differ from the default. */
export const PLATE_KIND = Object.freeze({ P5: "sky", P3: "wall", P4: "wall", P4B: "wall" });

const lin = (/** @type {number} */ v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const f = (/** @type {number} */ t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);

/**
 * sRGB (0–255) → CIELAB (D65).
 * @param {number} r @param {number} g @param {number} b
 * @returns {[number, number, number]}
 */
export function srgbToLab(r, g, b) {
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** HSV saturation 0–1. @param {number} r @param {number} g @param {number} b */
export function hsvSaturation(r, g, b) {
  const max = Math.max(r, g, b);
  return max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
}

/** @param {number[]} xs */
const median = (xs) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * QA one exported plate.
 * @param {Raw} img
 * @param {{ plateId: string, exempt?: Rect[] }} o exempt rects in image px
 * @returns {QaResult[]}
 */
export function qaPlate(img, { plateId, exempt = [] }) {
  const kind = /** @type {Record<string, string>} */ (PLATE_KIND)[plateId] ?? "interior";
  const { width: W, height: H, channels: C, data } = img;
  const n = CAPS.grid;
  const cells = Array.from({ length: n * n }, () => ({ r: 0, g: 0, b: 0, k: 0 }));
  /** @type {number[]} */
  const Ls = [];
  /** @type {number[]} */
  const bs = [];
  let opaque = 0;
  let extreme = 0;
  // sample every pixel on small exports, every other one on big ones
  const step = W * H > 1_000_000 ? 2 : 1;
  for (let y = 0; y < H; y += step) {
    for (let x = 0; x < W; x += step) {
      const i = (y * W + x) * C;
      if (C === 4 && data[i + 3] < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      opaque++;
      const cell = cells[Math.min(n - 1, Math.floor((y / H) * n)) * n + Math.min(n - 1, Math.floor((x / W) * n))];
      cell.r += r;
      cell.g += g;
      cell.b += b;
      cell.k++;
      const [L, , bb] = srgbToLab(r, g, b);
      if (kind === "wall") {
        Ls.push(L);
        bs.push(bb);
      }
      if ((L > CAPS.white || L < CAPS.black) && !exempt.some((e) => x >= e.x && x < e.x + e.w && y >= e.y && y < e.y + e.h)) extreme++;
    }
  }

  const cap = kind === "sky" ? CAPS.satSky : CAPS.satInterior;
  const minCell = (opaque / (n * n)) * 0.25; // ignore cells that are mostly transparent
  const sat = Math.max(0, ...cells.filter((c) => c.k > minCell).map((c) => hsvSaturation(c.r / c.k, c.g / c.k, c.b / c.k)));
  /** @type {QaResult[]} */
  const out = [
    { check: "saturation (max cell)", value: round(sat * 100), limit: `≤ ${cap * 100}%`, pass: sat <= cap },
    {
      check: "pure white/black share",
      value: round(opaque ? (extreme / opaque) * 100 : 0),
      limit: `≤ ${CAPS.extremeShare * 100}%`,
      pass: !opaque || extreme / opaque <= CAPS.extremeShare,
    },
  ];
  if (kind === "wall") {
    const L = median(Ls);
    const b = median(bs);
    out.push({ check: "wall L* (median)", value: round(L), limit: `${CAPS.wallL[0]}–${CAPS.wallL[1]}`, pass: L >= CAPS.wallL[0] && L <= CAPS.wallL[1] });
    out.push({ check: "wall b* (median)", value: round(b), limit: `+${CAPS.wallB[0]}…+${CAPS.wallB[1]}`, pass: b >= CAPS.wallB[0] && b <= CAPS.wallB[1] });
  }
  return out;
}

const round = (/** @type {number} */ v) => Math.round(v * 100) / 100;
