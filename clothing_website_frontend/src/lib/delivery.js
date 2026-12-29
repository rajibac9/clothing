/**
 * Delivery facts from world data. Nothing here is invented: no zones means
 * no fee line and no COD claim.
 */

import { formatNPR } from "./npr.js";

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
 * "NPR 100", or "From NPR 100" where the area decides.
 * @param {Pick<import("../worlds/schema.js").DeliveryZone, "fee" | "byArea">} zone
 */
export const feeText = (zone) => `${zone.byArea ? "From " : ""}${formatNPR(zone.fee)}`;

/**
 * Whether a shopper can buy on the site itself: a backend that takes orders
 * (every one but the read-only `erp`), a shop that is open for them, and
 * somewhere to deliver. Server only: the browser is told by its props.
 * @param {import("../worlds/schema.js").World} world
 */
export const sellsOnSite = (world) => process.env.BACKEND_MODE !== "erp" && world.commerce.enabled && Boolean(world.delivery?.zones.length);

/**
 * The first zone (the owner lists their main one first), for the home band.
 * @param {import("../worlds/schema.js").DeliveryZone[] | undefined} zones
 * @returns {import("../worlds/schema.js").DeliveryZone | null}
 */
export function mainZone(zones) {
  return zones?.[0] ?? null;
}
