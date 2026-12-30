/**
 * `fixtures` backend driver: the sample stores in src/worlds/fixtures and
 * src/lib/backend/fixtures/catalogue. Offline, deterministic, used by CI and
 * design work. Implements the same Driver contract as erp and storefront.
 *
 * Stock in the catalogue files is the RAW available quantity, so the cap and
 * status rules (contracts.stockOf) run here exactly as they do for erp.
 */

import { FIXTURE_WORLDS, fixtureHosts } from "../../../worlds/index.js";
import { STORIES } from "../../../worlds/schema.js";
import { stockOf } from "../../contracts.js";
import { createDemoCheckout } from "./checkout.js";
import closetNepal from "./catalogue/closet-nepal.test.json" with { type: "json" };
import tanaBana from "./catalogue/tana-bana.test.json" with { type: "json" };

/**
 * @typedef {{
 *   collections: { slug: string, name: string, nameNe: string | null, description: string | null, pieces: string[] }[],
 *   pieces: (Omit<import("../../contracts.js").PieceDTO, "variants"> & {
 *     variants: Omit<import("../../contracts.js").VariantDTO, "status" | "available">[]
 *   })[],
 *   stock: Record<string, number>
 * }} Catalogue
 */

/** @type {Record<string, Catalogue>} */
const CATALOGUES = {
  "closet-nepal.test": /** @type {Catalogue} */ (/** @type {unknown} */ (closetNepal)),
  "tana-bana.test": /** @type {Catalogue} */ (/** @type {unknown} */ (tanaBana)),
};

/** @param {string} host */
const catalogue = (host) => CATALOGUES[host] ?? null;

/**
 * @param {Catalogue} cat
 * @param {string} variantId
 */
const stockFor = (cat, variantId) => stockOf(cat.stock[variantId] ?? 0);

/**
 * @param {Catalogue["pieces"][number]} piece
 * @returns {import("../../contracts.js").PieceSummary}
 */
function summary(piece) {
  return {
    id: piece.id,
    slug: piece.slug,
    name: piece.name,
    nameNe: piece.nameNe,
    kind: piece.kind ?? null,
    price: piece.price,
    compareAt: piece.compareAt,
    image: piece.images[0] ?? null,
    cutout: piece.cutout,
    worn: piece.worn ?? null,
  };
}

/** @type {import("../../contracts.js").Driver} */
export const fixturesDriver = {
  async fetchWorld(host) {
    const world = FIXTURE_WORLDS[host] ?? null;
    // tests only: pin every fixture store to one story (B's e2e keeps running on closet-nepal, ADR 0020)
    const story = /** @type {any} */ (process.env.DEV_STORY_OVERRIDE);
    return world && STORIES.includes(story) ? { ...world, story } : world;
  },

  async listHosts() {
    return fixtureHosts();
  },

  async listCollections(host) {
    const cat = catalogue(host);
    if (!cat) return [];
    return cat.collections.map((c) => ({ slug: c.slug, name: c.name, nameNe: c.nameNe, count: c.pieces.length }));
  },

  async getCollection(host, slug) {
    const cat = catalogue(host);
    const col = cat?.collections.find((c) => c.slug === slug);
    if (!cat || !col) return null;
    const pieces = col.pieces
      .map((s) => cat.pieces.find((p) => p.slug === s))
      .filter((p) => p !== undefined)
      .map(summary);
    return { slug: col.slug, name: col.name, nameNe: col.nameNe, description: col.description, image: null, pieces };
  },

  async getPiece(host, slug) {
    const cat = catalogue(host);
    const piece = cat?.pieces.find((p) => p.slug === slug);
    if (!cat || !piece) return null;
    return {
      ...piece,
      kind: piece.kind ?? null,
      worn: piece.worn ?? null,
      notes: { ...piece.notes, about: piece.notes.about ?? null },
      media: { ...piece.media, clipUrl: piece.media.clipUrl ?? null }, // older fixture pieces predate the clip field
      variants: piece.variants.map((v) => ({ ...v, ...stockFor(cat, v.id) })),
    };
  },

  async listPieceSlugs(host) {
    return catalogue(host)?.pieces.map((p) => p.slug) ?? [];
  },

  async listPieces(host) {
    return (catalogue(host)?.pieces ?? []).map((p) => ({ ...summary(p), category: p.collection?.name ?? null }));
  },

  async getStock(host, pieceSlug) {
    const cat = catalogue(host);
    const piece = cat?.pieces.find((p) => p.slug === pieceSlug);
    if (!cat || !piece) return null;
    return {
      asOf: new Date().toISOString(),
      variants: Object.fromEntries(piece.variants.map((v) => [v.id, { ...stockFor(cat, v.id), price: v.price }])),
    };
  },

  checkout: createDemoCheckout(catalogue, (host) => /** @type {import("../../../worlds/schema.js").World | null} */ (FIXTURE_WORLDS[host] ?? null)),
};
