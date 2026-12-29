/**
 * Where the demo shops deliver: Pick & Drop's real areas and prices, under each
 * shop's own delivery zones, by the backend's rules (apps/storefront/services/delivery.py).
 */

import { toPaisa } from "../../money.js";
import file from "./delivery-areas.json" with { type: "json" };

/** @typedef {import("../../../worlds/schema.js").World} World */
/** @typedef {{ name: string, district: string, municipality: string, fee: number | null, at: [number, number] | null, areas: import("../../contracts.js").Area[] }} Row */

const DISTRICTS = /** @type {Record<string, { province: string, at: [number, number] | null }>} */ (/** @type {unknown} */ (file.districts));
const ROWS = /** @type {Row[]} */ (/** @type {unknown} */ (file.branches));
const title = (/** @type {string} */ s) => s.replace(/[A-Za-z]+/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
const areasIn = (/** @type {Row} */ b) => (b.areas.length ? b.areas : [/** @type {[string]} */ ([title(b.name)])]);

/** @param {World} world @param {string} district */
function zoneOf(world, district) {
  const zones = world.delivery?.zones ?? [];
  return zones.find((z) => z.districts?.includes(district)) ?? zones.find((z) => !z.districts?.length) ?? null;
}

/** Never less than the shop's fee; more where the shop says so and the courier charges more. @param {import("../../../worlds/schema.js").DeliveryZone} zone @param {number | null} price */
const feeFor = (zone, price) => (zone.byArea && price !== null && toPaisa(price.toFixed(2)) > toPaisa(zone.fee) ? price.toFixed(2) : zone.fee);

/** @param {World} world @returns {import("../../contracts.js").DeliveryDistrict[]} */
export function areasOf(world) {
  return Object.keys(DISTRICTS).sort().flatMap((name) => {
    const zone = zoneOf(world, name);
    const rows = ROWS.filter((b) => b.district === name);
    if (!zone || !rows.length) return [];
    const branches = rows.map((b) => ({ name: b.name, label: title(b.name), town: b.municipality, fee: feeFor(zone, b.fee), at: b.at, areas: areasIn(b) }));
    return [{ name, ...DISTRICTS[name], eta: zone.eta, cod: zone.cod, branches: branches.sort((a, b) => (a.label < b.label ? -1 : 1)) }];
  });
}

/** @param {World} world @param {string} branch @returns {import("../../contracts.js").QuoteDTO["delivery"]} */
export function deliveryTo(world, branch) {
  const row = ROWS.find((b) => b.name === branch);
  const zone = row && zoneOf(world, row.district);
  return zone ? { code: zone.code, label: zone.label, fee: feeFor(zone, row.fee), eta: zone.eta, cod: zone.cod } : null;
}

/** @param {string | undefined} branch @param {string | undefined} area */
export const findArea = (branch, area) => ROWS.some((b) => b.name === branch && areasIn(b).some(([label]) => label === area));
