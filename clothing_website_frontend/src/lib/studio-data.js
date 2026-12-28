/**
 * What the Studio page shows (ADR 0021), from the store's catalogue only:
 * a hero piece, the collections with a cover photo, a rail of photographed
 * pieces taken in turn from each collection, and a spotlight piece (full
 * dock). Server-only, like api-server.js.
 */

import { getCollection, getPiece, getWorld, listCollections } from "@/lib/api-server.js";

/** @typedef {import("@/lib/contracts.js").PieceSummary} PieceSummary */
/** @typedef {import("@/lib/contracts.js").PieceDTO} PieceDTO */

const RAIL = 10;

/**
 * @param {string} site
 * @returns {Promise<{ hero: PieceDTO | null, spotlight: PieceDTO | null, rail: PieceSummary[],
 *   collections: { slug: string, name: string, nameNe: string | null, count: number, image: import("@/lib/contracts.js").Img | null }[],
 *   total: number } | null>}
 */
export async function studioData(site) {
  const world = await getWorld(site);
  if (!world) return null;
  const refs = await listCollections(site);
  /** @type {PieceSummary[][]} */
  const lists = [];
  const collections = [];
  let total = 0;
  for (const ref of refs) {
    const col = await getCollection(site, ref.slug);
    const photographed = (col?.pieces ?? []).filter((p) => p.image);
    lists.push(photographed);
    total += ref.count;
    collections.push({ slug: ref.slug, name: ref.name, nameNe: ref.nameNe, count: ref.count, image: col?.image ?? photographed[0]?.image ?? null });
  }

  /** @type {PieceSummary[]} */
  const rail = [];
  const seen = new Set();
  for (let round = 0; rail.length < RAIL && lists.some((l) => l.length > round); round++) {
    for (const list of lists) {
      const p = list[round];
      if (p && !seen.has(p.slug) && rail.length < RAIL) {
        seen.add(p.slug);
        rail.push(p);
      }
    }
  }

  const heroSlug = world.heroPiece && seen.has(world.heroPiece) ? world.heroPiece : rail[0]?.slug;
  const hero = heroSlug ? await getPiece(site, heroSlug) : null;
  const spotSlug = rail.find((p) => p.slug !== heroSlug && p.slug !== rail[0]?.slug)?.slug ?? null;
  const spotlight = spotSlug ? await getPiece(site, spotSlug) : null;

  return { hero, spotlight, rail, collections: collections.filter((c) => c.image), total };
}
