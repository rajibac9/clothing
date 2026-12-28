/**
 * Placeholder plates as standalone SVG strings for the composite preview,
 * drawn exactly as src/scenes/plates/Plate.jsx draws them in the page, with
 * the world's four tokens resolved to colours (CSS `color-mix(in srgb)` is a
 * straight mix of the gamma-encoded channels). The crop window becomes the
 * viewBox, stretched to the viewport (preserveAspectRatio none), the same
 * as the page. These are placeholders, not generated assets.
 */

/** @typedef {{ ground: string, ink: string, stone: string, earth: string }} Tokens */
/** @typedef {import("../../src/worlds/stories/b-shutter/plates.js").Plate} Plate */
/** @typedef {import("../../src/worlds/stories/b-shutter/plates.js").Crop} Crop */

/**
 * @param {string} hex "#rrggbb"
 * @returns {[number, number, number]}
 */
export function hexToRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`not a #rrggbb colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * `color-mix(in srgb, a pct%, b)` as an rgb triple.
 * @param {string} a
 * @param {number} pct share of a, 0–100
 * @param {string} b
 * @returns {[number, number, number]}
 */
export function mixSrgb(a, pct, b) {
  const p = Math.min(Math.max(pct, 0), 100) / 100;
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return /** @type {[number, number, number]} */ (ca.map((v, i) => Math.round(v * p + cb[i] * (1 - p))));
}

/** @param {[number, number, number]} c */
export const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

/**
 * Fill for a shape tone, mixed into ground (Plate.jsx `toneFill`).
 * @param {Tokens} tokens
 * @param {"ground" | "ink" | "stone" | "earth"} tone
 * @param {number | undefined} mix
 * @returns {string}
 */
export function toneColour(tokens, tone, mix) {
  return rgb(mix === undefined || mix >= 100 ? hexToRgb(tokens[tone]) : mixSrgb(tokens[tone], mix, tokens.ground));
}

/**
 * viewBox (master units) for a crop window.
 * @param {Crop} crop
 * @returns {string}
 */
export function cropViewBox(crop) {
  const f = (/** @type {number} */ n) => Math.round(n * 1000 * 1000) / 1000;
  return `${f(crop.x0)} ${f(crop.y0)} ${f(crop.x1 - crop.x0)} ${f(crop.y1 - crop.y0)}`;
}

/**
 * One placeholder plate as an SVG document.
 * @param {Plate} plate
 * @param {Crop} crop
 * @param {{ width: number, height: number, tokens: Tokens, raised?: number }} opts
 *   raised: shutter position 0–1 for a clipped "shutter" plate (0 = down).
 * @returns {string}
 */
export function plateSvg(plate, crop, { width, height, tokens, raised = 0 }) {
  const rib = `fill="${rgb(hexToRgb(tokens.ink))}" fill-opacity="0.16"`;
  const gaps = [...new Set(plate.shapes.flatMap((s) => (s.t === "ribs" ? [s.gap] : [])))];
  const defs = gaps
    .map((g) => `<pattern id="rib-${g}" width="1000" height="${g}" patternUnits="userSpaceOnUse"><rect width="1000" height="${Math.max(1, g * 0.28)}" ${rib}/></pattern>`)
    .join("");
  const body = plate.shapes
    .map((s) => {
      const r = `x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}"`;
      const base = `<rect ${r} fill="${toneColour(tokens, s.tone, s.mix)}"/>`;
      return s.t === "ribs" ? `${base}<rect ${r} fill="url(#rib-${s.gap})"/>` : base;
    })
    .join("");
  const clip = plate.clip
    ? `<clipPath id="clip"><rect x="${plate.clip.x}" y="${plate.clip.y}" width="${plate.clip.w}" height="${plate.clip.h}"/></clipPath>`
    : "";
  const content = plate.clip
    ? `<g clip-path="url(#clip)"><g transform="translate(0 ${-raised * plate.clip.h})">${body}</g></g>`
    : body;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${cropViewBox(crop)}" preserveAspectRatio="none">` +
    `<defs>${defs}${clip}</defs>${content}</svg>`
  );
}
