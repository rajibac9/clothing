/**
 * Story manifest for scenario B, "The Shutter".
 * Creative source of truth: story/scenarios/B-shutter/ (CHARTER §8–9, BIBLE §4).
 *
 * Everything that differs between stores is data here or in the world, never
 * code. Plates, stations and the home walk live beside this file (M3).
 */

import { HOME_WALK } from "./beats.js";
import { PLATES } from "./plates.js";
import { PROFILES } from "./profiles.js";
import { STATIONS } from "./stations.js";

/**
 * @typedef {{
 *   label: string,
 *   archetypes: string[],
 *   display: "condensed" | "serif",
 *   textCase: "lower" | "sentence",
 *   cover: { withSince: string, withoutSince: string },
 *   statusOpen: string,
 *   statusClosed: string,
 * }} Dressing
 */

/** @type {Readonly<Record<"concrete" | "textile", Dressing>>} */
export const DRESSINGS = Object.freeze({
  concrete: {
    label: "Concrete (streetwear)",
    archetypes: ["streetwear", "formal", "minimal"],
    display: "condensed",
    textCase: "lower",
    cover: { withSince: "{street}, since {since}.", withoutSince: "{street}." },
    statusOpen: "shutter's up.",
    statusClosed: "the real one opens at {openTime}. this one's open.",
  },
  textile: {
    label: "Textile (traditional, bridal)",
    archetypes: ["traditional", "bridal", "womenswear"],
    display: "serif",
    textCase: "sentence",
    cover: { withSince: "{Street}, since {since}.", withoutSince: "{Street}." },
    statusOpen: "Open since {openTime}.",
    statusClosed: "The shop on {street} opens at {openTime}. This one is open.",
  },
});

/** Physical shop fronts (CHARTER §9). Anything but "shutter" swaps copy and warns. */
export const FRONTAGES = /** @type {const} */ (["shutter", "mall", "upper-floor", "kiosk", "none"]);

/** Optional shutter paint, off until V2 proves it (BIBLE §4). */
export const SHUTTER_PAINTS = /** @type {const} */ (["bare", "earth"]);

/** Night tint over exterior plates only, % of `--ink` (BIBLE §4). Never on stations. */
export const SKY_TINT = Object.freeze({ predawn: 15, day: 0, evening: 10, night: 25 });

/** Shutter rest position on home, fraction of the screen (STORYBOARD B0). */
export const SHUTTER_RISE = Object.freeze({ open: 0.4, closed: 0.3 });

/** Default dressing per archetype when `scene.dressing` is unset. */
export const DEFAULT_DRESSING = Object.freeze({
  streetwear: "concrete",
  formal: "concrete",
  minimal: "concrete",
  traditional: "textile",
  bridal: "textile",
  womenswear: "textile",
});

/** Manifest consumed by the world registry and validateWorld(). */
export const B_SHUTTER = Object.freeze({
  id: "b-shutter",
  dressings: DRESSINGS,
  frontages: FRONTAGES,
  shutterPaints: SHUTTER_PAINTS,
  /** Hard requirements: no branch or no hours means B is unavailable (CHARTER §9). */
  requires: Object.freeze({ location: true, hours: true }),
  plates: PLATES,
  stations: STATIONS,
  /** The streetwear walk; every archetype's walk is in `profiles` (BIBLE §10). */
  walk: HOME_WALK,
  profiles: PROFILES,
  /** Rooms in walk order, for the footer and route names (STORYBOARD B9). */
  rooms: Object.freeze([
    { id: "shutter", label: "Shutter", labelNe: "सटर", href: "/" },
    { id: "rail", label: "Rail", labelNe: "र्‍याक", href: "/collection" },
    { id: "tailor", label: "Tailor", labelNe: "दर्जी", href: "/atelier", needs: "atelier" },
    { id: "counter", label: "Counter", labelNe: "काउन्टर", href: "/bag" },
    { id: "roof", label: "Roof", labelNe: "छत", href: "/visit" },
  ]),
});
