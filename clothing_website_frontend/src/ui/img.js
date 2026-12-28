/**
 * Sizes for garment photos. An owner uploads whatever the camera made (up to
 * 5 MB), so photos on `/media/` go through Next's image resizer: a phone gets a
 * phone-sized file. Resized only, never tinted, cropped or retouched (law 4).
 * The fixtures' own `/assets/` files are already cut to size and pass as they are.
 */

/** The only widths the resizer will make (next.config.mjs). */
export const IMAGE_WIDTHS = Object.freeze([400, 600, 900, 1200, 1600]);
/** A tiny copy whose upscaling is the blur of a soft shadow. */
export const SHADOW_WIDTH = 48;
export const IMAGE_QUALITY = 75;

const uploaded = (/** @type {string} */ url) => url.startsWith("/media/");

/**
 * One size of a photo.
 * @param {string} url
 * @param {number} width one of IMAGE_WIDTHS, or SHADOW_WIDTH
 * @returns {string}
 */
export function sized(url, width) {
  return uploaded(url) ? `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=${IMAGE_QUALITY}` : url;
}

/**
 * `src`, `srcSet` and `sizes` for an <img>.
 * @param {string} url
 * @param {string} sizes how wide the photo is shown, in CSS
 * @returns {{ src: string, srcSet?: string, sizes?: string }}
 */
export function imgSources(url, sizes) {
  if (!uploaded(url)) return { src: url };
  return { src: sized(url, 900), srcSet: IMAGE_WIDTHS.map((w) => `${sized(url, w)} ${w}w`).join(", "), sizes };
}
