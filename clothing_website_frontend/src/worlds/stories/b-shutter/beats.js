/**
 * The home walk for B as data (STORYBOARD §1, BIBLE §2).
 *
 * Each block is one pinned full-screen frame. `len` is how many screens of
 * scroll it holds before the next block cuts in (phone and desktop use the
 * same fractions of a screen). Snap points fall on block starts, so the
 * scroll positions below are where each beat lands:
 *
 *   street 0 · door 0.45 · rail 1.65, 2.85 · up close 4.05 · index 4.85
 *   · roof 5.65 · loop 7.85 · footer 8.45
 *
 * A block whose slot is empty for a store (no hero, a one-piece rail, no
 * detail stills, no atelier) is dropped by resolveBeats(); the walk stays
 * continuous.
 *
 * HOME_WALK is the streetwear profile's walk (BIBLE §10). The other
 * archetypes' walks are built from these blocks in profiles.js.
 * `recipe` is the block's layout recipe (DESIGN_SYSTEM §3 vocabulary).
 */

/**
 * @typedef {"rail" | "offset-5-7" | "offset-3-9" | "cut" | "detail-strip" | "index"} Recipe
 * @typedef {{ collection: number } | "hero"} Slot
 * @typedef {{
 *   id: string, beats: string[], kind: "street" | "station" | "cut" | "roof" | "loop",
 *   len: number, recipe: Recipe, key?: string, plates?: string[], crop?: "street",
 *   station?: string, slot?: Slot, pose?: number,
 *   content?: "detail" | "index" | "atelier",
 *   move?: "shutter-rise" | "roof-push" | "shutter-fall",
 *   rise?: { open: number, closed: number } | number,
 * }} Block
 */

/** @type {readonly Block[]} */
export const HOME_WALK = Object.freeze([
  {
    id: "street",
    beats: ["B0", "B1", "B2"],
    kind: "street",
    key: "K01",
    plates: ["P1", "P2"],
    crop: "street",
    move: "shutter-rise",
    len: 0.45,
    recipe: "cut",
    // screens of rise inside the block: open 15→100% over 0.40, closed 0→100% over 0.30 (+0.15 hold)
    rise: { open: 0.4, closed: 0.3 },
  },
  { id: "door", beats: ["B3"], kind: "station", station: "door", slot: "hero", len: 1.2, recipe: "rail" },
  { id: "rail-0", beats: ["B4"], kind: "station", station: "rail-a", slot: { collection: 0 }, pose: 0, len: 1.2, recipe: "rail" },
  { id: "rail-1", beats: ["B5"], kind: "station", station: "rail-a", slot: { collection: 1 }, pose: 1, len: 1.2, recipe: "rail" },
  { id: "up-close", beats: ["B5b"], kind: "cut", content: "detail", len: 0.8, recipe: "detail-strip" },
  { id: "index", beats: ["B6"], kind: "cut", content: "index", len: 0.8, recipe: "index" },
  {
    id: "roof",
    beats: ["B7"],
    kind: "roof",
    key: "K09",
    plates: ["P5", "P6"],
    crop: "street",
    move: "roof-push",
    len: 2.2,
    recipe: "cut",
    rise: 0.8, // P6 down 39% vh, P5 down 1.9% vh over 0.8 screen, then the visit card holds 1.4
  },
  { id: "loop", beats: ["B8", "B9"], kind: "loop", key: "K11", plates: ["P1", "P2"], crop: "street", move: "shutter-fall", len: 0.6, recipe: "cut" },
]);

/** Roof plate push from K08 to K09, in % of viewport height (BIBLE K08). */
export const ROOF_PUSH = Object.freeze({ P6: 39, P5: 1.9 });

/**
 * @template P
 * @typedef {Block & { piece?: P, index: number }} ResolvedBlock
 */

/**
 * Drop blocks whose content this store does not have, and attach the piece
 * each station shows. Pure: the page passes in what it fetched.
 * @template P
 * @param {readonly Block[]} walk
 * @param {{ hero: P | null, rail: P[], heroHasDetails: boolean, hasIndex: boolean, hasShop: boolean,
 *           hasAtelier?: boolean }} have
 * @returns {ResolvedBlock<P>[]}
 */
export function resolveBeats(walk, have) {
  /** @type {ResolvedBlock<P>[]} */
  const out = [];
  for (const block of walk) {
    let piece;
    if (block.kind === "station") {
      piece = (block.slot === "hero" ? have.hero : have.rail[block.slot?.collection ?? -1]) ?? undefined;
      if (!piece) continue;
    }
    if (block.kind === "cut" && block.content === "detail" && !(have.hero && have.heroHasDetails)) continue;
    if (block.kind === "cut" && block.content === "index" && !have.hasIndex) continue;
    if (block.kind === "cut" && block.content === "atelier" && !have.hasAtelier) continue;
    if (block.kind === "roof" && !have.hasShop) continue;
    out.push({ ...block, piece, index: out.length });
  }
  return out;
}

/**
 * Scroll position (in screens) where each block lands: the sum of the
 * previous blocks' `len`.
 * @param {readonly { id: string, len: number }[]} blocks
 * @returns {Record<string, number>}
 */
export function landings(blocks) {
  /** @type {Record<string, number>} */
  const at = {};
  let s = 0;
  for (const b of blocks) {
    at[b.id] = Math.round(s * 100) / 100;
    s += b.len;
  }
  return at;
}
