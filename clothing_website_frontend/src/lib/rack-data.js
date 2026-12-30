/**
 * What hangs where on the Rack (ADR 0023), from the store's catalogue only:
 * every piece on the rail of its own kind. The rail holding the store's hero
 * piece comes first, with that piece in front. A rail hangs the pieces that have a
 * cut-out photo and lists the rest as links; only a rail with no cut-outs at
 * all hangs photo prints (ADR 0024). Whoever stands in the line the home opens with
 * doesn't hang as well (ADR 0042). A department whose things can't hang stands on
 * the turning table, by the same rules (ADR 0030). Server-only, like api-server.js.
 */

import { getPiece, getWorld, listPieces } from "@/lib/api-server.js";
import { LINE } from "@/scenes/looks/index.js";
import { DEPARTMENTS, departmentOf } from "@/sections/rack/departments.js";

/** As many as read as one rail. */
export const RAIL_MAX = 8;

/** @typedef {import("@/sections/rack/departments.js").Department & {
 *   pieces: import("@/lib/contracts.js").PieceDTO[], unhung: import("@/lib/contracts.js").PieceSummary[] }} StockedDepartment */

/**
 * The other pieces hanging on a piece's own rail (its page ends with them).
 * @param {string} site store host
 * @param {import("@/lib/contracts.js").PieceDTO} piece
 * @returns {Promise<{ id: string, name: string, path?: string, stands?: true, wheel?: true, pieces: import("@/lib/contracts.js").PieceSummary[] } | null>}
 */
export async function sameRail(site, piece) {
  const world = await getWorld(site);
  if (world?.story !== "c-rack") return null;
  const all = await listPieces(site);
  const kindOf = (/** @type {import("@/lib/contracts.js").ShelfPiece} */ p) => departmentOf(p.name, { kind: p.kind, category: p.category });
  const mine = all.find((p) => p.slug === piece.slug);
  if (!mine) return null;
  const { id, name, path, stands, wheel } = kindOf(mine);
  return { id, name, path, stands, wheel, pieces: all.filter((p) => p.slug !== piece.slug && p.cutout && kindOf(p).id === id).slice(0, RAIL_MAX) };
}

/**
 * The line of people the home opens with (ADR 0042): every piece photographed on
 * somebody, in the catalogue's order.
 * @param {string} site store host
 * @returns {Promise<import("@/lib/contracts.js").PieceDTO[]>} none when there are too few for a line
 */
export async function wornPieces(site) {
  const worn = [...inLine(await listPieces(site))];
  return (await Promise.all(worn.map((slug) => getPiece(site, slug)))).filter((p) => p !== null);
}

/** Who is in that line, by slug. @param {import("@/lib/contracts.js").PieceSummary[]} all */
const inLine = (all) => {
  const worn = all.filter((p) => p.worn).slice(0, LINE.most);
  return new Set(worn.length < LINE.least ? [] : worn.map((p) => p.slug));
};

/**
 * @param {string} site store host
 * @returns {Promise<StockedDepartment[]>} only departments with something to hang
 */
export async function rackDepartments(site) {
  const world = await getWorld(site);
  if (!world) return [];
  const all = await listPieces(site);
  const line = inLine(all);
  const isHero = (/** @type {{ slug: string }} */ p) => p.slug === world.heroPiece;
  const departments = await Promise.all(
    DEPARTMENTS.map(async (d) => {
      const mine = all
        .filter((p) => departmentOf(p.name, { kind: p.kind, category: p.category }).id === d.id)
        .sort((a, b) => Number(isHero(b)) - Number(isHero(a)));
      const cut = mine.filter((p) => p.cutout);
      const chosen = (cut.length ? cut : mine.filter((p) => !line.has(p.slug))).slice(0, RAIL_MAX);
      // the full piece (sizes, stock) only for what hangs; the rest are links
      const pieces = (await Promise.all(chosen.map((p) => getPiece(site, p.slug)))).filter((p) => p !== null);
      return { ...d, pieces, unhung: mine.filter((p) => !chosen.includes(p)) };
    }),
  );
  return departments
    .filter((d) => d.pieces.length > 0)
    .sort((a, b) => Number(b.pieces.some(isHero)) - Number(a.pieces.some(isHero)));
}

/** @typedef {import("@/sections/rack/departments.js").Department & { pieces: import("@/lib/contracts.js").PieceDTO[] }} Kind */

/**
 * Everything the shop sells, kind by kind, for its own pages (ADR 0043): pieces that
 * hang or stand first, then on somebody, then those whose photo is still to come.
 * @param {string} site store host
 * @returns {Promise<Kind[]>} only kinds with something in them
 */
export async function shopKinds(site) {
  const all = await listPieces(site);
  const place = (/** @type {import("@/lib/contracts.js").PieceSummary} */ p) => (p.cutout ? 0 : p.worn ? 1 : p.image ? 2 : 3);
  const kinds = await Promise.all(
    DEPARTMENTS.map(async (d) => {
      const mine = all.filter((p) => departmentOf(p.name, { kind: p.kind, category: p.category }).id === d.id).sort((a, b) => place(a) - place(b));
      return { ...d, pieces: (await Promise.all(mine.map((p) => getPiece(site, p.slug)))).filter((p) => p !== null) };
    }),
  );
  return kinds.filter((k) => k.pieces.length > 0);
}
