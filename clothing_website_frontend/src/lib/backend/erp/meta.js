import { isShape, SHAPES } from "../../garment-kind.js";

/**
 * validatePieceMeta(): reads `Product.metadata.storefront` (owner-edited JSON,
 * BACKEND_INTEGRATION §6). Strict where it gates visibility (published,
 * approved: only literal `true` counts); forgiving where it only describes
 * (an invalid field becomes null and is reported, the piece still shows).
 */

/**
 * @typedef {{
 *   published: boolean, approved: boolean, allowPreorder: boolean,
 *   nameNe: string | null, kind: import("../../garment-kind.js").Shape | null,
 *   plinth: string | null, care: string | null,
 *   fabric: import("../../contracts.js").PieceNotes["fabric"],
 *   fit: import("../../contracts.js").PieceNotes["fit"],
 *   media: { cutoutUrl: string | null, cutoutShadowUrl: string | null, turntableUrl: string | null, reelHlsUrl: string | null, clipUrl: string | null,
 *            lightSide: "left" | "right" | null, hookTipY: number | null },
 *   seo: { title: string | null, description: string | null, keywordsNe: string[] }
 * }} PieceMeta
 */

const MAX_TEXT = 600;

/**
 * @param {unknown} metadata `Product.metadata` (the whole object).
 * @returns {{ meta: PieceMeta, problems: string[] }}
 */
export function validatePieceMeta(metadata) {
  /** @type {string[]} */
  const problems = [];
  const sf = obj(obj(metadata).storefront);

  /** @param {unknown} v @param {string} at */
  const text = (v, at) => {
    if (v == null || v === "") return null;
    if (typeof v === "string" && v.length <= MAX_TEXT) return v.trim() || null;
    problems.push(`${at}: text up to ${MAX_TEXT} characters`);
    return null;
  };
  /** @param {unknown} v @param {string} at */
  const httpsUrl = (v, at) => {
    if (v == null || v === "") return null;
    if (typeof v === "string" && /^(https:\/\/|\/media\/)/.test(v)) return v;
    problems.push(`${at}: https:// or /media/ URL required`);
    return null;
  };

  const fabricIn = sf.fabric == null ? null : obj(sf.fabric);
  const fitIn = sf.fit == null ? null : obj(sf.fit);
  const mediaIn = obj(sf.media);
  const seoIn = obj(sf.seo);

  let gsm = fabricIn?.gsm ?? null;
  if (gsm !== null && !(Number.isInteger(gsm) && gsm > 0 && gsm < 2000)) {
    problems.push("fabric.gsm: whole number");
    gsm = null;
  }

  let chart = fitIn?.chart ?? null;
  if (chart !== null) {
    const c = obj(chart);
    const rowsOk = Array.isArray(c.rows) && c.rows.length <= 20 &&
      c.rows.every((r) => r && typeof r === "object" && Object.values(r).every((v) => typeof v === "string" || typeof v === "number"));
    if ((c.unit === "cm" || c.unit === "in") && rowsOk) chart = { unit: c.unit, rows: /** @type {any} */ (c.rows) };
    else {
      problems.push("fit.chart: { unit: cm|in, rows: [{...}] }");
      chart = null;
    }
  }

  let lightSide = mediaIn.light_side ?? null;
  if (lightSide !== null && lightSide !== "left" && lightSide !== "right") {
    problems.push("media.light_side: left or right");
    lightSide = null;
  }
  let hookTipY = mediaIn.hook_tip_y ?? null;
  if (hookTipY !== null && !(typeof hookTipY === "number" && hookTipY >= 0 && hookTipY <= 0.2)) {
    problems.push("media.hook_tip_y: 0..0.2 of image height");
    hookTipY = null;
  }

  let kind = sf.kind ?? null;
  if (kind !== null && !isShape(kind)) {
    problems.push(`kind: one of ${SHAPES.join(", ")}`);
    kind = null;
  }

  const keywordsNe = Array.isArray(seoIn.keywords_ne) ? seoIn.keywords_ne.filter((k) => typeof k === "string").slice(0, 12) : [];

  return {
    problems,
    meta: {
      published: sf.published === true,
      approved: sf.approved === true,
      allowPreorder: sf.allow_preorder === true,
      nameNe: text(sf.name_ne, "name_ne"),
      kind,
      plinth: text(sf.plinth_note, "plinth_note"),
      care: text(sf.care_note, "care_note"),
      fabric: fabricIn
        ? { composition: text(fabricIn.composition, "fabric.composition"), gsm, origin: text(fabricIn.origin, "fabric.origin") }
        : null,
      fit: fitIn
        ? {
            profile: text(fitIn.profile, "fit.profile"),
            modelNote: text(fitIn.model_note, "fit.model_note"),
            sizeTipOut: text(fitIn.size_tip_out, "fit.size_tip_out"),
            chart: /** @type {any} */ (chart),
          }
        : null,
      media: {
        cutoutUrl: httpsUrl(mediaIn.cutout_url, "media.cutout_url"),
        cutoutShadowUrl: httpsUrl(mediaIn.cutout_shadow_url, "media.cutout_shadow_url"),
        turntableUrl: httpsUrl(mediaIn.turntable_url, "media.turntable_url"),
        reelHlsUrl: httpsUrl(mediaIn.reel_hls_url, "media.reel_hls_url"),
        // a short (≤ 5 s), silent, 2:3 on-model MP4 that ends on the piece's first photo (ADR 0019)
        clipUrl: httpsUrl(mediaIn.clip_url, "media.clip_url"),
        lightSide: /** @type {any} */ (lightSide),
        hookTipY,
      },
      seo: { title: text(seoIn.title, "seo.title"), description: text(seoIn.description, "seo.description"), keywordsNe },
    },
  };
}

/** @param {unknown} v @returns {Record<string, any>} */
function obj(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? /** @type {Record<string, any>} */ (v) : {};
}
