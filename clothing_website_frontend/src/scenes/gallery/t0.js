/**
 * The Gallery's T0 tier (ADR 0020; law 1): baked stills of the real room,
 * one per photo shape, made by scripts/gallery-bake.mjs. Pure: shared by the
 * bake script, the server reader and the tests. No three.js here.
 *
 * In a still the print is centred and `printFrac` of the height; the manifest
 * records its exact rect (fractions of the still), so CSS can scale the still
 * around any photo box: still height = box height / frame.h, and so on.
 */

/** Bake sizes: a narrow still for phones, a wide one for desktops. */
export const BAKE = Object.freeze({
  printFrac: 0.36, // print height / still height: room enough for the arch crown and the plinth
  variants: Object.freeze({
    phone: Object.freeze({ w: 900, h: 1500 }),
    desk: Object.freeze({ w: 1760, h: 1600 }),
  }),
});

/** @typedef {{ x: number, y: number, w: number, h: number }} Frame */
/** @typedef {{ avif: string, webp: string, frame: Frame }} StillVariant */
/** @typedef {{ phone: StillVariant, desk: StillVariant }} Still */
/** @typedef {{ host: string, stills: Record<string, Still> }} T0 */

/**
 * Photos with the same shape share a still (the niche is the same).
 * @param {number} aspect photo w / h
 */
export function stillKey(aspect) {
  // via the 4-place value the page writes in data-aspect (and the bake reads),
  // so 0.66650… and "0.6665" land on the same key
  return Number(aspect.toFixed(4)).toFixed(3);
}

const URL_RE = /^\/assets\/gallery\/[a-z0-9.-]+\/s\d+-(phone|desk)\.(avif|webp)$/;
const isFrac = (/** @type {unknown} */ n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;

/**
 * Validate a baked manifest for this store. Null when it is missing, malformed,
 * for another store, or baked with other colours (the room would not match the
 * page; rerun the bake).
 * @param {unknown} json
 * @param {{ host: string, tokens: Record<string, string> }} world
 * @returns {T0 | null}
 */
export function parseT0(json, world) {
  const m = /** @type {any} */ (json);
  if (!m || m.version !== 1 || m.host !== world.host || !m.stills || typeof m.stills !== "object") return null;
  for (const k of ["ground", "ink", "stone", "earth"]) {
    if (String(m.tokens?.[k] ?? "").toLowerCase() !== String(world.tokens[k] ?? "").toLowerCase()) return null;
  }
  /** @type {Record<string, Still>} */
  const stills = {};
  for (const [key, s] of Object.entries(m.stills)) {
    if (!/^\d\.\d{3}$/.test(key)) continue;
    const ok = ["phone", "desk"].every((v) => {
      const x = /** @type {any} */ (s)?.[v];
      return x && URL_RE.test(x.avif) && URL_RE.test(x.webp) && ["x", "y", "w", "h"].every((p) => isFrac(x.frame?.[p])) && x.frame.h > 0;
    });
    if (ok) {
      const pick = (/** @type {"phone" | "desk"} */ v) => {
        const x = /** @type {any} */ (s)[v];
        return { avif: x.avif, webp: x.webp, frame: { x: x.frame.x, y: x.frame.y, w: x.frame.w, h: x.frame.h } };
      };
      stills[key] = { phone: pick("phone"), desk: pick("desk") };
    }
  }
  return Object.keys(stills).length ? { host: m.host, stills } : null;
}

/**
 * The still for a photo of this shape, or null (that bay shows without a room).
 * @param {T0 | null} t0
 * @param {number} aspect
 * @returns {Still | null}
 */
export function stillFor(t0, aspect) {
  return t0?.stills[stillKey(aspect)] ?? null;
}

/**
 * CSS custom properties that place a still around its photo box.
 * @param {Still} still
 * @returns {Record<string, string>}
 */
export function stillVars(still) {
  const v = (/** @type {StillVariant} */ s, /** @type {"phone" | "desk"} */ k) => {
    const size = BAKE.variants[k];
    return {
      [`--fx-${k}`]: String(s.frame.x),
      [`--fy-${k}`]: String(s.frame.y),
      [`--fw-${k}`]: String(s.frame.w),
      [`--fh-${k}`]: String(s.frame.h),
      [`--sa-${k}`]: String(Math.round((size.w / size.h) * 10000) / 10000),
    };
  };
  return { ...v(still.phone, "phone"), ...v(still.desk, "desk") };
}
