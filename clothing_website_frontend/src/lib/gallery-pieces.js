/**
 * Which pieces hang in the Gallery (ADR 0019): up to seven photographed
 * pieces, taken in turn from each collection so the wall shows the shop's
 * range. Shared by home (stores whose story is the Gallery) and /gallery.
 * A photo wider than 0.80 (w / h) doesn't hang (DESIGN_SYSTEM §4 "Wide
 * garments"): on a phone it can't reach 546 px without cropping more than 6% a
 * side. Nor does somebody cut out of their photo (ADR 0042): a print has a background. The piece still sells from its collection and its own page.
 */

import { getCollection, getPiece, listCollections } from "@/lib/api-server.js";
import { galleryHangs } from "@/scenes/gallery/index.js";

/** Most bays on the wall. */
export const MAX_BAYS = 7;

/**
 * @param {string} site store host
 * @returns {Promise<{ pieces: import("@/lib/contracts.js").PieceDTO[], rail: import("@/lib/contracts.js").CollectionRef | null }>}
 */
export async function galleryPieces(site) {
  const refs = await listCollections(site);
  const lists = [];
  for (const ref of refs) {
    const col = await getCollection(site, ref.slug);
    lists.push((col?.pieces ?? []).filter((p) => p.image && p.image.url !== p.worn?.url));
  }

  /** @type {import("@/lib/contracts.js").PieceDTO[]} */
  const pieces = [];
  const seen = new Set();
  for (let round = 0; pieces.length < MAX_BAYS && lists.some((l) => l.length > round); round++) {
    for (const list of lists) {
      const summary = list[round];
      if (!summary || seen.has(summary.slug) || pieces.length >= MAX_BAYS) continue;
      seen.add(summary.slug);
      const piece = await getPiece(site, summary.slug);
      const img = piece?.images[0];
      if (piece && img && (!img.w || !img.h || galleryHangs(img.w / img.h))) pieces.push(piece);
    }
  }
  return { pieces, rail: refs[0] ?? null };
}
