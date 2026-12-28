/**
 * Real-plate manifest (written by scripts/make-plates.mjs, ADR 0016) →
 * per-plate sources for Plate.jsx. Strict: anything unexpected drops that
 * plate (or the whole manifest), and the page keeps the placeholder. Law 1:
 * home is never broken or empty.
 */

/** @typedef {{ avif: string, webp: string, w: number, h: number }} PlateFileSrc */
/** @typedef {{ phone: PlateFileSrc, desktop: PlateFileSrc }} PlateSrc */

const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(avif|webp)$/;
const SEGMENT = /^[a-z0-9-]+$/;

/**
 * @param {unknown} f
 * @param {string} base URL prefix
 * @returns {PlateFileSrc | null}
 */
function file(f, base) {
  if (!f || typeof f !== "object") return null;
  const o = /** @type {Record<string, unknown>} */ (f);
  const ok =
    typeof o.avif === "string" && FILE.test(o.avif) && o.avif.endsWith(".avif") &&
    typeof o.webp === "string" && FILE.test(o.webp) && o.webp.endsWith(".webp") &&
    Number.isInteger(o.w) && Number.isInteger(o.h) && /** @type {number} */ (o.w) > 0 && /** @type {number} */ (o.h) > 0;
  if (!ok) return null;
  return { avif: `${base}/${o.avif}`, webp: `${base}/${o.webp}`, w: /** @type {number} */ (o.w), h: /** @type {number} */ (o.h) };
}

/**
 * Validate a parsed manifest and turn it into URL sources.
 * @param {unknown} json
 * @param {{ story: string, dressing: string, plateIds: string[] }} expect
 * @returns {Record<string, PlateSrc>} empty when the manifest is unusable
 */
export function plateSources(json, { story, dressing, plateIds }) {
  if (!SEGMENT.test(story) || !SEGMENT.test(dressing)) return {};
  if (!json || typeof json !== "object") return {};
  const m = /** @type {Record<string, unknown>} */ (json);
  if (m.story !== story || m.dressing !== dressing || m.version !== 1 || !m.plates || typeof m.plates !== "object") return {};
  const base = `/assets/story/${story}/${dressing}`; // src/proxy.js serves only /assets/* as static files
  /** @type {Record<string, PlateSrc>} */
  const out = {};
  for (const [id, entry] of Object.entries(/** @type {Record<string, unknown>} */ (m.plates))) {
    if (!plateIds.includes(id) || !entry || typeof entry !== "object") continue;
    const e = /** @type {Record<string, unknown>} */ (entry);
    const phone = file(e.phone, base);
    const desktop = file(e.desktop, base);
    if (phone && desktop) out[id] = { phone, desktop };
  }
  return out;
}
