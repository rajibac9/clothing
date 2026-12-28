/**
 * The data contract between drivers and pages (docs/BACKEND_INTEGRATION.md §2, §5).
 *
 * Rules:
 * - Drivers build these field by field (whitelist). A field the driver cannot
 *   fill is null; it is never invented.
 * - Money is a decimal string ("4850.00") end to end, always tax-inclusive.
 * - `available` is capped at 10. Cost, on-hand, reserved and warehouse names
 *   never appear in any DTO.
 *
 * This module has no runtime code besides the constants below; it is imported
 * for its typedefs.
 */

/** Stock is never shown above this number. */
export const AVAILABLE_CAP = 10;

/** At or below this, status is "low_stock". */
export const LOW_STOCK_AT = 3;

/** Keys that must never appear in any DTO (checked by tests and the RSC payload probe). */
export const FORBIDDEN_DTO_KEYS = Object.freeze([
  "cost", "cost_price", "costPrice", "on_hand", "onHand", "on_hand_quantity", "reserved", "reserved_quantity",
  "reorder_level", "reorder_quantity", "warehouse", "warehouse_name", "warehouses", "effective_cost_price",
]);

/** @typedef {"in_stock" | "low_stock" | "out_of_stock"} StockStatus */

/** @typedef {{ code: string, label: string }} SizeOpt */

/** @typedef {{ code: string, name: string, hex: string | null }} ColourOpt  hex = the real dye colour, from product data */

/**
 * @typedef {{
 *   url: string, alt: string, w: number | null, h: number | null,
 *   role: "front" | "back" | "side" | "detail" | "cutout" | "other",
 *   caption?: string | null
 * }} Img
 */

/**
 * A background-removed garment photo, with the facts the station layout needs.
 * `hookTipY` is the hanger hook tip as a fraction of image height (0..1);
 * `aspect` is w/h; `lightSide` is the side the photo was lit from. Each is null
 * until measured (scripts/cutout-check.mjs, M3) or confirmed by the owner.
 * `small` is a 600 px wide copy of the same file, for a garment that isn't in front
 * (uploaded photos are resized by src/ui/img.js instead);
 * `shadow` is its soft wall shadow as a tiny transparent image; without one the
 * page makes a soft shadow from the cut-out itself;
 * `back` is the same garment from behind on the same frame, if the store photographed
 * it: with one, the piece page turns it all the way round. Never a guess (law 7).
 * @typedef {Img & { small?: string | null, shadow?: string | null, back?: string | null, lightSide: "left" | "right" | null, hookTipY: number | null, aspect: number | null }} Cutout
 */

/**
 * @typedef {{
 *   id: string, sku: string, size: string | null, colour: string | null,
 *   price: string, compareAt: string | null,
 *   status: StockStatus, available: number
 * }} VariantDTO
 */

/**
 * @typedef {{
 *   plinth: string | null,
 *   about?: string | null,
 *   care: string | null,
 *   fabric: { composition: string | null, gsm: number | null, origin: string | null } | null,
 *   fit: {
 *     profile: string | null, modelNote: string | null, sizeTipOut: string | null,
 *     chart: { unit: "cm" | "in", rows: Record<string, string | number>[] } | null
 *   } | null
 * }} PieceNotes
 */

/**
 * @typedef {{
 *   id: string, slug: string, name: string, nameNe: string | null, kind?: string | null,
 *   collection: { slug: string, name: string } | null,
 *   price: string, compareAt: string | null, taxInclusive: true,
 *   images: Img[], cutout: Cutout | null, details: Img[],
 *   sizes: SizeOpt[], colours: ColourOpt[], variants: VariantDTO[],
 *   preorder: boolean,
 *   notes: PieceNotes,
 *   media: { turntableUrl: string | null, reelHlsUrl: string | null, clipUrl: string | null },
 *   seo: { title: string | null, description: string | null, keywordsNe: string[] }
 * }} PieceDTO
 */

/**
 * What a collection walk or index row needs; no stock (stock is always live).
 * @typedef {{
 *   id: string, slug: string, name: string, nameNe: string | null, kind?: string | null,
 *   price: string, compareAt: string | null,
 *   image: Img | null, cutout: Cutout | null
 * }} PieceSummary
 */

/** Every piece in the shop, with its category's name. @typedef {PieceSummary & { category: string | null }} ShelfPiece */

/** @typedef {{ slug: string, name: string, nameNe: string | null, count: number }} CollectionRef */

/**
 * @typedef {{
 *   slug: string, name: string, nameNe: string | null, description: string | null,
 *   image: Img | null, pieces: PieceSummary[]
 * }} CollectionDTO
 */

/**
 * Live stock for one piece. Keys are variant ids.
 * @typedef {{ asOf: string, variants: Record<string, { available: number, status: StockStatus, price: string }> }} StockDTO
 */

/** @typedef {import("../worlds/schema.js").World} WorldDTO */

/**
 * Dev-only report: products left out (with why) and visible products whose
 * owner metadata had fields ignored.
 * @typedef {{ hidden: { slug: string, reason: string }[], warnings: { slug: string, reason: string }[] }} CatalogueHealth
 */

/**
 * Every backend driver implements this. `refresh` forgets anything the driver
 * keeps in memory, so a revalidated page is rendered from fresh data.
 * @typedef {{
 *   fetchWorld(host: string): Promise<unknown | null>,
 *   listHosts(): Promise<string[]>,
 *   listCollections(host: string): Promise<CollectionRef[]>,
 *   getCollection(host: string, slug: string): Promise<CollectionDTO | null>,
 *   getPiece(host: string, slug: string): Promise<PieceDTO | null>,
 *   listPieceSlugs(host: string): Promise<string[]>,
 *   listPieces(host: string): Promise<ShelfPiece[]>,
 *   getStock(host: string, pieceSlug: string): Promise<StockDTO | null>,
 *   catalogueHealth?(host: string): Promise<CatalogueHealth>,
 *   refresh?(): void,
 * }} Driver
 */

/**
 * Cap and classify a raw available quantity.
 * @param {number} quantity Raw available (on hand − reserved) from the backend.
 * @returns {{ available: number, status: StockStatus }}
 */
export function stockOf(quantity) {
  const n = Number.isFinite(quantity) ? Math.max(0, Math.floor(quantity)) : 0;
  return {
    available: Math.min(n, AVAILABLE_CAP),
    status: n <= 0 ? "out_of_stock" : n <= LOW_STOCK_AT ? "low_stock" : "in_stock",
  };
}

/**
 * Paths of any forbidden keys in a value (deep). Used by tests and the
 * health route to prove nothing sensitive is in a DTO.
 * @param {unknown} node
 * @param {string} [path]
 * @returns {string[]}
 */
export function forbiddenKeysIn(node, path = "$") {
  if (Array.isArray(node)) return node.flatMap((v, i) => forbiddenKeysIn(v, `${path}[${i}]`));
  if (node === null || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([k, v]) => [
    ...(FORBIDDEN_DTO_KEYS.includes(k) ? [`${path}.${k}`] : []),
    ...forbiddenKeysIn(v, `${path}.${k}`),
  ]);
}
