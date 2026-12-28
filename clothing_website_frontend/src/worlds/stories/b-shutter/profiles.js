/**
 * Archetype profiles for B (BIBLE §10, rev 1.2, approved 2026-12-20).
 *
 * One story, four structures. `world.archetype` picks the profile (walk
 * order, rail stations, threshold, footer, nav phrasing); `scene.dressing`
 * still picks the materials. All of it is data, so onboarding a store never
 * needs a code change.
 *
 * Invariants (ARCHETYPES §6): B3, the door, is the first station in every
 * profile; B4a (the atelier) is a cut, never a station; the threshold rests
 * where the clock script says, whatever its shape.
 */

import { HOME_WALK } from "./beats.js";

/** @typedef {import("./beats.js").Block} Block */
/** @typedef {"roll-up" | "fold"} Threshold */
/** @typedef {"colophon" | "branches" | "rooms" | "legal"} FooterPart */

/**
 * @typedef {{
 *   id: "streetwear" | "traditional" | "formal" | "womenswear",
 *   walk: readonly Block[],
 *   threshold: Threshold,
 *   doorHoldMs: number,
 *   footer: readonly FooterPart[],
 *   nav: { rail: string, railNe: string, visit: string, visitNe: string, bag: string, bagNe: string },
 * }} Profile
 * doorHoldMs: the light hold on B3 (formal: 900 ms). Data only until real
 *   plates exist: a placeholder wall has no light to hold.
 * nav *Ne: native review pending [NR] (STORYBOARD §1b).
 */

/** The streetwear walk's blocks by id, the parts every walk is built from. */
const B = /** @type {Record<string, Block>} */ (Object.fromEntries(HOME_WALK.map((b) => [b.id, b])));

/** B4a: K06 in cols 1–5, the process caption in 7–12 (BIBLE §10). */
const ATELIER = Object.freeze({
  id: "atelier",
  beats: ["B4a"],
  kind: /** @type {const} */ ("cut"),
  content: /** @type {const} */ ("atelier"),
  recipe: /** @type {const} */ ("offset-5-7"),
  plates: ["P7"],
  len: 0.8,
});

/** Traditional: the register early, then a glide along the wall (rail-b by the post, then rail-a). */
const TRADITIONAL_WALK = Object.freeze([
  B.street,
  B.door,
  B.index,
  B["up-close"],
  { ...B["rail-0"], station: "rail-b", pose: 0 },
  ATELIER,
  { ...B["rail-1"], station: "rail-a", pose: 1 },
  B.roof,
  B.loop,
]);

/** Formal: up close first, as `offset-3-9`. */
const FORMAL_WALK = Object.freeze([
  B.street,
  B.door,
  { ...B["up-close"], recipe: /** @type {const} */ ("offset-3-9") },
  B["rail-0"],
  B["rail-1"],
  B.index,
  B.roof,
  B.loop,
]);

const NAV_PLAIN = Object.freeze({ rail: "Rail", railNe: "र्‍याक", visit: "Visit", visitNe: "पसल", bag: "Bag", bagNe: "झोला" });
const NAV_WARM = Object.freeze({
  rail: "The collection",
  railNe: "संग्रह",
  visit: "Visit us",
  visitNe: "पसल आउनुहोस्",
  bag: "Your bag",
  bagNe: "तपाईंको झोला",
});

/** @type {Readonly<Record<Profile["id"], Profile>>} */
export const PROFILES = Object.freeze({
  streetwear: { id: "streetwear", walk: HOME_WALK, threshold: "roll-up", doorHoldMs: 0, footer: ["rooms", "legal"], nav: NAV_PLAIN },
  traditional: {
    id: "traditional",
    walk: TRADITIONAL_WALK,
    threshold: "fold",
    doorHoldMs: 0,
    footer: ["colophon", "branches", "rooms", "legal"],
    nav: NAV_WARM,
  },
  formal: { id: "formal", walk: FORMAL_WALK, threshold: "roll-up", doorHoldMs: 900, footer: ["rooms", "legal"], nav: NAV_PLAIN },
  womenswear: {
    id: "womenswear",
    walk: Object.freeze(TRADITIONAL_WALK.filter((b) => b.id !== "atelier")),
    threshold: "fold",
    doorHoldMs: 0,
    footer: ["colophon", "branches", "rooms", "legal"],
    nav: NAV_WARM,
  },
});

/** Archetype → profile (ARCHETYPES §2: minimal walks as streetwear, bridal as traditional). */
export const PROFILE_OF = Object.freeze({
  streetwear: "streetwear",
  minimal: "streetwear",
  formal: "formal",
  traditional: "traditional",
  bridal: "traditional",
  womenswear: "womenswear",
});

/**
 * The profile a store walks. Unknown archetypes (validateWorld rejects them)
 * fall back to streetwear, today's walk.
 * @param {{ archetype: string }} world
 * @returns {Profile}
 */
export function resolveProfile(world) {
  const id = /** @type {Record<string, Profile["id"]>} */ (PROFILE_OF)[world.archetype] ?? "streetwear";
  return PROFILES[id];
}

/**
 * How many non-hero stations a walk can show (how many rail pieces to fetch).
 * @param {readonly Block[]} walk
 */
export function railStations(walk) {
  return walk.filter((b) => b.kind === "station" && b.slot !== "hero").length;
}
