/**
 * Fixture world registry. Used by the `fixtures` backend driver and the
 * check-worlds gate. Real stores come from the ERP (M1), never from here.
 */

import closetNepal from "./fixtures/closet-nepal.json" with { type: "json" };
import tanaBana from "./fixtures/tana-bana.json" with { type: "json" };

/** Raw fixture worlds, keyed by host. Validate before use. */
export const FIXTURE_WORLDS = Object.freeze(
  /** @type {Record<string, unknown>} */ ({
    [closetNepal.host]: closetNepal,
    [tanaBana.host]: tanaBana,
  }),
);

/** @returns {string[]} Hosts that have a fixture world. */
export function fixtureHosts() {
  return Object.keys(FIXTURE_WORLDS);
}
