/**
 * What hangs where on the Rack (ADR 0023), from the store's catalogue only:
 * every piece on the rail of its own kind. The rail holding the store's hero
 * piece comes first, with that piece in front. A rail hangs the pieces that have a
 * cut-out photo and lists the rest as links; only a rail with no cut-outs at
 * all hangs photo prints (ADR 0024). A department whose things can't hang stands on
 * the turning table, by the same rules (ADR 0030). Server-only, like api-server.js.
 */

import { getPiece, getWorld, listPieces } from "@/lib/api-server.js";
import { DEPARTMENTS, departmentOf } from "@/sections/rack/departments.js";

/** As many as read as one rail. */
export const RAIL_MAX = 8;

/** @typedef {import("@/sections/rack/departments.js").Department & {
 *   pieces: import("@/lib/contracts.js").PieceDTO[], unhung: import("@/lib/contracts.js").PieceSummary[] }} StockedDepartment */

/**
 * The other pieces hanging on a piece's own rail (its page ends with them).
 * @param {string} site store host
 * @param {import("@/lib/contracts.js").PieceDTO} piece
 * @returns {Promise<{ id: string, name: string, stands?: true, wheel?: true, pieces: import("@/lib/contracts.js").PieceSummary[] } | null>}
 */
export async function sameRail(site, piece) {
  const world = await getWorld(site);
  if (world?.story !== "c-rack") return null;
  const all = await listPieces(site);
  const kindOf = (/** @type {import("@/lib/contracts.js").ShelfPiece} */ p) => departmentOf(p.name, { kind: p.kind, category: p.category });
  const mine = all.find((p) => p.slug === piece.slug);
  if (!mine) return null;
  const { id, name, stands, wheel } = kindOf(mine);
  return { id, name, stands, wheel, pieces: all.filter((p) => p.slug !== piece.slug && p.cutout && kindOf(p).id === id).slice(0, RAIL_MAX) };
}

/**
 * @param {string} site store host
 * @returns {Promise<StockedDepartment[]>} only departments with something to hang
 */
export async function rackDepartments(site) {
  const world = await getWorld(site);
  if (!world) return [];
  const all = await listPieces(site);
  const isHero = (/** @type {{ slug: string }} */ p) => p.slug === world.heroPiece;
  const departments = await Promise.all(
    DEPARTMENTS.map(async (d) => {
      const mine = all
        .filter((p) => departmentOf(p.name, { kind: p.kind, category: p.category }).id === d.id)
        .sort((a, b) => Number(isHero(b)) - Number(isHero(a)));
      const cut = mine.filter((p) => p.cutout);
      const chosen = (cut.length ? cut : mine).slice(0, RAIL_MAX);
      // the full piece (sizes, stock) only for what hangs; the rest are links
      const pieces = (await Promise.all(chosen.map((p) => getPiece(site, p.slug)))).filter((p) => p !== null);
      return { ...d, pieces, unhung: mine.filter((p) => !chosen.includes(p)) };
    }),
  );
  return departments
    .filter((d) => d.pieces.length > 0)
    .sort((a, b) => Number(b.pieces.some(isHero)) - Number(a.pieces.some(isHero)));
}
