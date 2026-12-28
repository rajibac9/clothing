/**
 * Story copy filled from world data. Status lines are never free text: they
 * come from templates and hours data, and are shown only when true.
 */

import { typicalTime } from "../lib/hours.js";
import { DRESSINGS } from "./stories/b-shutter/index.js";

/**
 * Fill `{key}` and `{Key}` (capitalised) placeholders.
 * @param {string} template
 * @param {Record<string, string>} values
 * @returns {string}
 */
export function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const lower = key.charAt(0).toLowerCase() + key.slice(1);
    const value = values[lower];
    if (value === undefined) return match;
    return key === lower ? value : value.charAt(0).toUpperCase() + value.slice(1);
  });
}

/**
 * The B0 cover line: owner's `coverLine` if set, else the dressing template.
 * No `since` → street only (never an invented year).
 * @param {import("./schema.js").World} world Validated world.
 * @returns {string}
 */
export function coverLine(world) {
  if (world.coverLine) return world.coverLine;
  const dressing = DRESSINGS[world.scene?.dressing ?? "concrete"];
  const street = world.locations[0].street;
  const streetCased = dressing.textCase === "lower" ? street.toLowerCase() : street;
  return world.since
    ? fill(dressing.cover.withSince, { street: streetCased, since: String(world.since.ad) })
    : fill(dressing.cover.withoutSince, { street: streetCased });
}

/**
 * B2 captions after the shutter rises, one per clock state (STORYBOARD B2,
 * §1a). Both are rendered; CSS shows the true one (html[data-shop]).
 * @param {import("./schema.js").World} world
 * @returns {{ open: string, closed: string }}
 */
export function shutterCaptions(world) {
  const dressing = DRESSINGS[world.scene?.dressing ?? "concrete"];
  const loc = world.locations[0];
  const openTime = typicalTime(world.hours[loc.code], "open") ?? "";
  const street = dressing.textCase === "lower" ? loc.street.toLowerCase() : loc.street;
  return {
    open: fill(dressing.statusOpen, { openTime, street }),
    closed: fill(dressing.statusClosed, { openTime, street }),
  };
}

/**
 * B8 line as the shutter comes down: shutter frontages say "Shutter down",
 * other frontages "Closing" (CHARTER §9). Null if the shop never opens.
 * @param {import("./schema.js").World} world
 * @returns {string | null}
 */
export function loopLine(world) {
  const loc = world.locations[0];
  const close = typicalTime(world.hours[loc.code], "close");
  if (!close) return null;
  return loc.frontage === "shutter"
    ? `Shutter down at ${close}. The website stays open.`
    : `Closing at ${close}. The website stays open.`;
}
