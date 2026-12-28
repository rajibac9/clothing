/**
 * WCAG 2.x contrast ratio for #rrggbb colours. Used by validateWorld() and
 * scripts/check-contrast.mjs.
 */

/**
 * @param {string} hex "#rrggbb"
 * @returns {number} Relative luminance 0..1.
 */
export function luminance(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * @param {string} a "#rrggbb"
 * @param {string} b "#rrggbb"
 * @returns {number} Contrast ratio, 1..21.
 */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Minimum ratios against `--ground` (DESIGN_SYSTEM §1). */
export const CONTRAST_MIN = /** @type {const} */ ({ ink: 7, stone: 3 });
