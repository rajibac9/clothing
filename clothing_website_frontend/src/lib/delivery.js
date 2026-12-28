/**
 * Delivery facts from world data. Nothing here is invented: no zones means
 * no fee line and no COD claim.
 */

/**
 * The COD note for the 24 px price row, or null when COD is not offered.
 * All zones → "COD"; some → "COD in {short}" for the first COD zone.
 * @param {import("../worlds/schema.js").DeliveryZone[] | undefined} zones
 * @returns {string | null}
 */
export function codNote(zones) {
  const list = zones ?? [];
  const cod = list.filter((z) => z.cod);
  if (cod.length === 0) return null;
  if (cod.length === list.length) return "COD";
  return `COD in ${cod[0].short ?? cod[0].label}`;
}

/**
 * The first zone (the owner lists their main one first), for the home band.
 * @param {import("../worlds/schema.js").DeliveryZone[] | undefined} zones
 * @returns {import("../worlds/schema.js").DeliveryZone | null}
 */
export function mainZone(zones) {
  return zones?.[0] ?? null;
}
