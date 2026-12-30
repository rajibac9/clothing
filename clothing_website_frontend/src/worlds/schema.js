/**
 * validateWorld(): the gate every store config passes before it renders.
 * Owner data arrives as JSON (Tenant.settings.fashion_space merged with ERP
 * records, see docs/BACKEND_INTEGRATION.md §6), so bad data is rejected here
 * with readable messages instead of breaking a page.
 *
 * Errors make the world unusable. Warnings render, but are shown to the owner.
 */

import { CONTRAST_MIN, contrastRatio } from "../lib/contrast.js";
import { validateClosures, validateWeeklyHours } from "../lib/hours.js";
import { normaliseWhatsAppNumber } from "../lib/whatsapp.js";
import { B_SHUTTER, DEFAULT_DRESSING } from "./stories/b-shutter/index.js";

/** The only four colour tokens (law 2). */
export const TOKEN_KEYS = /** @type {const} */ (["ground", "ink", "stone", "earth"]);

/** Known archetypes. */
export const ARCHETYPES = /** @type {const} */ (["streetwear", "formal", "minimal", "traditional", "bridal", "womenswear"]);

/**
 * Stories a store's home can be (store data: Tenant.settings.fashion_space.story).
 * "b-shutter" is the default (ADR 0009); "a-gallery" is the Gallery (ADR 0019, 0020);
 * "c-rack" is the Rack, one rail per kind of garment (ADR 0022, 0023).
 */
export const STORIES = /** @type {const} */ (["b-shutter", "a-gallery", "c-rack"]);

/**
 * Keys that must never appear anywhere in a world: decoration the law bans,
 * and inventory/cost data that must never reach the browser.
 */
export const FORBIDDEN_KEYS = Object.freeze([
  "gradient", "glow", "neon", "backdropFilter", "backdrop_filter", "textShadow", "text_shadow", "gold",
  "cost", "costPrice", "cost_price", "onHand", "on_hand", "reserved", "reservedQuantity", "warehouse", "warehouses",
]);

/** Minimum secrets when the owner turns them on (spec: a set, not a gimmick). */
export const MIN_SECRETS = 12;

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * @typedef {{
 *   code: string, name: string, street: string, city: string,
 *   frontage: (typeof import("./stories/b-shutter/index.js").FRONTAGES)[number],
 *   landmark?: string | null, shopFrontPhoto?: string | null, mapUrl?: string | null, phone?: string | null
 * }} Location
 */

/**
 * A delivery zone the owner serves. `fee` is a tax-inclusive decimal string.
 * `short` is the few-letter label used in the 24 px price row ("Valley").
 * @typedef {{ code: string, label: string, labelNe?: string | null, short?: string | null,
 *             fee: string, eta: string, cod: boolean, byArea?: boolean, districts?: string[] }} DeliveryZone
 * `byArea`: `fee` is the least it costs, and an area the courier charges more for costs more (ADR 0036).
 * `districts`: demo shops only, which districts it is for (none: everywhere else); a real shop's backend knows.
 */

/** Longest footer colophon, in characters (BIBLE §10). */
export const MAX_COLOPHON = 80;

/** Return window shown on every page; Nepal's consumer rule is at least 7 days. */
export const MIN_RETURN_DAYS = 7;

/**
 * @typedef {{
 *   host: string,
 *   brand: { name: string, nameNe?: string | null, mark?: string | null },
 *   archetype: typeof ARCHETYPES[number],
 *   tokens: Record<typeof TOKEN_KEYS[number], string>,
 *   story: typeof STORIES[number],
 *   demo?: boolean,
 *   scene?: { dressing?: "concrete" | "textile", shutterPaint?: "bare" | "earth" },
 *   since?: { ad: number, bs: number } | null,
 *   coverLine?: string | null,
 *   colophon?: string | null,
 *   contact: { whatsapp: string, viber?: string | null, orderChannel?: "whatsapp" | "viber", email?: string | null },
 *   heroPiece?: string | null,
 *   delivery?: { zones: DeliveryZone[] },
 *   policy: { returnDays: number, complaintsPhone?: string | null },
 *   locations: Location[],
 *   hours: Record<string, import("../lib/hours.js").WeeklyHours>,
 *   closures?: Record<string, import("../lib/hours.js").Closure[]>,
 *   rooms?: { atelier?: { enabled: boolean } },
 *   secrets?: { enabled: boolean, items?: unknown[] },
 *   commerce: { enabled: boolean, vat?: boolean, payFirst?: "delivery" | null },
 *   legal?: { name?: string, pan?: string, docscpNo?: string | null },
 * }} World
 */

/**
 * @typedef {{ ok: boolean, errors: string[], warnings: string[], world: World | null }} WorldCheck
 */

/** One SVG path and nothing else, whoever sent it. @param {unknown} v @returns {v is string} */
export const isMark = (v) => typeof v === "string" && v.length <= 4000 && /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]*$/.test(v);

/**
 * Validate a world config.
 * @param {unknown} input Raw world JSON.
 * @returns {WorldCheck} `world` is the input with defaults resolved, or null when invalid.
 */
export function validateWorld(input) {
  /** @type {string[]} */ const errors = [];
  /** @type {string[]} */ const warnings = [];

  if (!isObject(input)) return { ok: false, errors: ["world must be an object"], warnings, world: null };
  const w = /** @type {Record<string, any>} */ (input);

  findForbiddenKeys(w, "").forEach((path) => errors.push(`forbidden key "${path}"`));

  if (typeof w.host !== "string" || !/^[a-z0-9.-]+$/.test(w.host)) errors.push("host: lowercase hostname required");
  if (!isObject(w.brand) || !nonEmpty(w.brand.name)) errors.push("brand.name: required");
  // the logo's mark: one SVG path on a 64 x 64 board, and nothing that could be anything else (ADR 0043)
  if (isObject(w.brand) && w.brand.mark != null && !isMark(w.brand.mark)) errors.push("brand.mark: one SVG path on a 64 x 64 board");
  if (!ARCHETYPES.includes(w.archetype)) errors.push(`archetype: one of ${ARCHETYPES.join(", ")}`);

  checkTokens(w.tokens, errors);

  if (!STORIES.includes(w.story)) errors.push(`story: one of ${STORIES.join(", ")}`);

  const dressing = w.scene?.dressing ?? DEFAULT_DRESSING[/** @type {keyof typeof DEFAULT_DRESSING} */ (w.archetype)];
  if (!(dressing in B_SHUTTER.dressings)) errors.push(`scene.dressing: one of ${Object.keys(B_SHUTTER.dressings).join(", ")}`);
  const paint = w.scene?.shutterPaint ?? "bare";
  if (!B_SHUTTER.shutterPaints.includes(paint)) errors.push(`scene.shutterPaint: one of ${B_SHUTTER.shutterPaints.join(", ")}`);

  if (!isObject(w.contact) || !normaliseWhatsAppNumber(w.contact.whatsapp)) {
    errors.push("contact.whatsapp: a Nepali mobile number is required (orders go through WhatsApp)");
  }
  if (isObject(w.contact) && w.contact.viber != null && !normaliseWhatsAppNumber(w.contact.viber)) {
    errors.push("contact.viber: a Nepali mobile number, or null");
  }
  if (isObject(w.contact) && w.contact.orderChannel === "viber" && !w.contact.viber) {
    errors.push("contact.orderChannel is viber but contact.viber is not set");
  }
  if (isObject(w.contact) && w.contact.orderChannel != null && !["whatsapp", "viber"].includes(/** @type {any} */ (w.contact.orderChannel))) {
    errors.push("contact.orderChannel: whatsapp or viber");
  }
  if (!isObject(w.commerce) || typeof w.commerce.enabled !== "boolean") errors.push("commerce.enabled: boolean required");
  if (isObject(w.commerce) && w.commerce.vat != null && typeof w.commerce.vat !== "boolean") errors.push("commerce.vat: boolean, or leave it out");
  if (isObject(w.commerce) && w.commerce.payFirst != null && w.commerce.payFirst !== "delivery") errors.push('commerce.payFirst: "delivery", or leave it out');
  if (w.heroPiece != null && (typeof w.heroPiece !== "string" || !/^[a-z0-9][a-z0-9-]{0,119}$/.test(w.heroPiece))) {
    errors.push("heroPiece: a product slug, or null");
  }

  checkDelivery(w.delivery, errors, warnings);
  const returnDays = /** @type {any} */ (w.policy)?.returnDays;
  if (!Number.isInteger(returnDays) || returnDays < MIN_RETURN_DAYS) {
    errors.push(`policy.returnDays: whole number ≥ ${MIN_RETURN_DAYS} (the return window is shown on every page)`);
  }

  checkLocations(w, errors, warnings);

  // a demo store shows sample photos and says so on every page (ADR 0018); real shops never set it
  if (w.demo != null && typeof w.demo !== "boolean") errors.push("demo: boolean, or leave it out");

  // one footer line about where the clothes are made (BIBLE §10); never invented, so optional
  if (w.colophon != null && (typeof w.colophon !== "string" || !w.colophon.trim() || w.colophon.length > MAX_COLOPHON || /[\r\n]/.test(w.colophon))) {
    errors.push(`colophon: one line of 1–${MAX_COLOPHON} characters, or null`);
  }

  if (w.since == null) warnings.push("since: not set; cover falls back to the street name");
  else if (!Number.isInteger(w.since.ad) || !Number.isInteger(w.since.bs)) errors.push("since: { ad, bs } integers");

  if (w.secrets?.enabled === true) {
    const count = Array.isArray(w.secrets.items) ? w.secrets.items.length : 0;
    if (count < MIN_SECRETS) errors.push(`secrets: ${count} defined, at least ${MIN_SECRETS} needed when enabled`);
  }

  const ok = errors.length === 0;
  const world = ok
    ? /** @type {World} */ ({ ...w, scene: { ...w.scene, dressing, shutterPaint: paint } })
    : null;
  return { ok, errors, warnings, world };
}

/**
 * @param {unknown} tokens
 * @param {string[]} errors
 */
function checkTokens(tokens, errors) {
  if (!isObject(tokens)) {
    errors.push(`tokens: object with exactly ${TOKEN_KEYS.join(", ")}`);
    return;
  }
  const t = /** @type {Record<string, unknown>} */ (tokens);
  const extra = Object.keys(t).filter((k) => !TOKEN_KEYS.includes(/** @type {any} */ (k)));
  if (extra.length) errors.push(`tokens: only four tokens allowed, remove ${extra.join(", ")}`);
  let allHex = true;
  for (const key of TOKEN_KEYS) {
    if (typeof t[key] !== "string" || !HEX.test(/** @type {string} */ (t[key]))) {
      errors.push(`tokens.${key}: #rrggbb required`);
      allHex = false;
    }
  }
  if (!allHex) return;
  const tk = /** @type {Record<string, string>} */ (t);
  const ink = contrastRatio(tk.ink, tk.ground);
  if (ink < CONTRAST_MIN.ink) errors.push(`tokens: ink on ground is ${ink.toFixed(2)}:1, needs ≥ ${CONTRAST_MIN.ink}:1`);
  const stone = contrastRatio(tk.stone, tk.ground);
  if (stone < CONTRAST_MIN.stone) errors.push(`tokens: stone on ground is ${stone.toFixed(2)}:1, needs ≥ ${CONTRAST_MIN.stone}:1`);
}

/**
 * Delivery zones are optional; without them no fee or COD claim is shown.
 * @param {unknown} delivery
 * @param {string[]} errors
 * @param {string[]} warnings
 */
function checkDelivery(delivery, errors, warnings) {
  if (delivery == null) {
    warnings.push("delivery: not set; no delivery fee or COD note is shown");
    return;
  }
  const zones = isObject(delivery) ? delivery.zones : undefined;
  if (!Array.isArray(zones) || zones.length > 6) {
    errors.push("delivery.zones: array of up to 6 zones");
    return;
  }
  const seen = new Set();
  zones.forEach((z, i) => {
    const at = `delivery.zones[${i}]`;
    if (!isObject(z)) return errors.push(`${at}: object required`);
    if (!nonEmpty(z.code) || seen.has(z.code)) errors.push(`${at}.code: required and unique`);
    seen.add(z.code);
    if (!nonEmpty(z.label)) errors.push(`${at}.label: required`);
    if (z.short != null && (!nonEmpty(z.short) || z.short.length > 16)) errors.push(`${at}.short: up to 16 characters`);
    if (typeof z.fee !== "string" || !/^\d+(\.\d{1,2})?$/.test(z.fee)) errors.push(`${at}.fee: decimal string, e.g. "100.00"`);
    if (!nonEmpty(z.eta) || z.eta.length > 24) errors.push(`${at}.eta: up to 24 characters, e.g. "1–2 days"`);
    if (typeof z.cod !== "boolean") errors.push(`${at}.cod: boolean`);
    if (z.byArea != null && typeof z.byArea !== "boolean") errors.push(`${at}.byArea: boolean`);
  });
}

/**
 * B needs at least one shop with an address and hours (CHARTER §9).
 * @param {Record<string, any>} w
 * @param {string[]} errors
 * @param {string[]} warnings
 */
function checkLocations(w, errors, warnings) {
  if (!Array.isArray(w.locations) || w.locations.length === 0) {
    errors.push("locations: B (The Shutter) needs at least one active shop with an address");
    return;
  }
  const seen = new Set();
  w.locations.forEach((loc, i) => {
    const at = `locations[${i}]`;
    if (!isObject(loc)) return errors.push(`${at}: object required`);
    if (!nonEmpty(loc.code)) return errors.push(`${at}.code: required`);
    if (seen.has(loc.code)) errors.push(`${at}.code: duplicate "${loc.code}"`);
    seen.add(loc.code);
    if (!nonEmpty(loc.street) || !nonEmpty(loc.city)) errors.push(`${at}: street and city required`);
    if (!B_SHUTTER.frontages.includes(/** @type {any} */ (loc.frontage))) {
      errors.push(`${at}.frontage: one of ${B_SHUTTER.frontages.join(", ")}`);
    } else if (loc.frontage !== "shutter") {
      warnings.push(`${at}.frontage is "${loc.frontage}": shutter lines become "Closing at" lines`);
    }
    if (!loc.shopFrontPhoto) warnings.push(`${at}.shopFrontPhoto: not set; /visit shows the card without a photo`);
    const hourErrors = w.hours?.[loc.code] === undefined
      ? ["missing; B (The Shutter) requires weekly hours"]
      : validateWeeklyHours(w.hours[loc.code]);
    hourErrors.forEach((e) => errors.push(`hours.${loc.code}: ${e}`));
    const closures = /** @type {any} */ (w.closures)?.[loc.code];
    if (closures !== undefined) validateClosures(closures).forEach((e) => errors.push(`closures.${loc.code}${e}`));
  });
}

/**
 * Paths of forbidden keys anywhere in the object tree.
 * @param {unknown} node
 * @param {string} path
 * @returns {string[]}
 */
function findForbiddenKeys(node, path) {
  if (Array.isArray(node)) return node.flatMap((v, i) => findForbiddenKeys(v, `${path}[${i}]`));
  if (!isObject(node)) return [];
  return Object.entries(/** @type {Record<string, unknown>} */ (node)).flatMap(([k, v]) => {
    const here = path ? `${path}.${k}` : k;
    return [...(FORBIDDEN_KEYS.includes(k) ? [here] : []), ...findForbiddenKeys(v, here)];
  });
}

/** @param {unknown} v @returns {v is Record<string, unknown>} */
function isObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** @param {unknown} v @returns {v is string} */
function nonEmpty(v) {
  return typeof v === "string" && v.trim().length > 0;
}
