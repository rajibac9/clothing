/**
 * The only data door for pages and route handlers (server-only).
 * Chooses the backend driver from BACKEND_MODE, validates what comes back,
 * refuses any DTO that carries a forbidden key, and caches per host with
 * `${host}:<tag>` tags (docs/BACKEND_INTEGRATION.md §7).
 *
 * Stock is the exception: getStock() is never cached.
 */

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { forbiddenKeysIn } from "./contracts.js";
import { fixturesDriver } from "./backend/fixtures/index.js";
import { validateWorld } from "../worlds/schema.js";

/** ISR window for catalogue data, seconds. */
const CATALOGUE_REVALIDATE = 300;

/**
 * One driver per process, whichever bundle asks: pages and route handlers may
 * each carry their own copy of this module, and must share one login and one
 * catalogue memo (and POST /api/revalidate must clear the memo pages read).
 * @type {{ [k: symbol]: Promise<import("./contracts.js").Driver> | undefined }}
 */
const shared = /** @type {any} */ (globalThis);
const DRIVER = Symbol.for("fashion-space.driver");

/**
 * The driver for this deployment. The live ones are imported lazily so fixtures
 * mode never loads their credential handling.
 * @returns {Promise<import("./contracts.js").Driver>}
 */
function driver() {
  shared[DRIVER] ??= (async () => {
    const mode = process.env.BACKEND_MODE ?? "fixtures";
    if (mode === "fixtures") return fixturesDriver;
    if (mode === "erp") return (await import("./backend/erp/index.js")).createErpDriver(process.env);
    if (mode === "storefront") return (await import("./backend/storefront/index.js")).createStorefrontDriver(process.env);
    throw new Error(`BACKEND_MODE "${mode}" is unknown. Use "fixtures", "erp" or "storefront".`);
  })();
  return shared[DRIVER];
}

/**
 * Fail closed: a DTO with a forbidden key is logged and withheld, never rendered.
 * @template T
 * @param {string} what
 * @param {T} dto
 * @returns {T | null}
 */
function guard(what, dto) {
  const leaks = forbiddenKeysIn(dto);
  if (leaks.length === 0) return dto;
  console.error(`[api-server] withheld ${what}: forbidden keys ${leaks.join(", ")}`);
  return null;
}

/**
 * The validated world for a host, or null when the host has no store or its
 * config is invalid (errors are logged for the owner, never shown to shoppers).
 * @param {string} host
 * @returns {Promise<import("../worlds/schema.js").World | null>}
 */
export async function getWorld(host) {
  "use cache";
  cacheTag(`${host}:all`, `${host}:world`);
  cacheLife({ revalidate: CATALOGUE_REVALIDATE });

  const raw = await (await driver()).fetchWorld(host);
  if (raw === null) return null;
  const result = validateWorld(raw);
  if (!result.ok) {
    console.error(`[world] ${host} is invalid:\n  ${result.errors.join("\n  ")}`);
    return null;
  }
  return result.world;
}

/**
 * Why a host has no world: unknown (not ours → 404) or invalid (ours, but
 * the owner's data fails validation → a quiet "closed for a moment" page,
 * never a broken shop). Only a display name leaves this function.
 * @param {string} host
 * @returns {Promise<{ state: "unknown" } | { state: "invalid", name: string | null }>}
 */
export async function getWorldIssue(host) {
  "use cache";
  cacheTag(`${host}:all`, `${host}:world`);
  cacheLife({ revalidate: CATALOGUE_REVALIDATE });

  const raw = await (await driver()).fetchWorld(host);
  if (raw === null) return { state: "unknown" };
  const name = /** @type {any} */ (raw)?.brand?.name;
  return { state: "invalid", name: typeof name === "string" && name.trim() ? name.trim().slice(0, 60) : null };
}

/**
 * Hosts to prerender at build time. Cache Components needs at least one.
 * @returns {Promise<string[]>}
 */
export async function listSites() {
  return (await driver()).listHosts();
}

/**
 * @param {string} host
 * @returns {Promise<import("./contracts.js").CollectionRef[]>}
 */
export async function listCollections(host) {
  "use cache";
  cacheTag(`${host}:all`, `${host}:collections`);
  cacheLife({ revalidate: CATALOGUE_REVALIDATE });
  return guard(`collections for ${host}`, await (await driver()).listCollections(host)) ?? [];
}

/**
 * @param {string} host
 * @param {string} slug
 * @returns {Promise<import("./contracts.js").CollectionDTO | null>}
 */
export async function getCollection(host, slug) {
  "use cache";
  cacheTag(`${host}:all`, `${host}:collections`, `${host}:collection:${slug}`);
  cacheLife({ revalidate: CATALOGUE_REVALIDATE });
  return guard(`collection ${slug}`, await (await driver()).getCollection(host, slug));
}

/**
 * A piece with stock as of render time. Pages refresh stock live via
 * /api/storefront/stock before any order action.
 * @param {string} host
 * @param {string} slug
 * @returns {Promise<import("./contracts.js").PieceDTO | null>}
 */
export async function getPiece(host, slug) {
  "use cache";
  cacheTag(`${host}:all`, `${host}:piece:${slug}`);
  cacheLife({ revalidate: CATALOGUE_REVALIDATE });
  return guard(`piece ${slug}`, await (await driver()).getPiece(host, slug));
}

/**
 * Slugs to prerender for a host.
 * @param {string} host
 * @returns {Promise<string[]>}
 */
export async function listPieceSlugs(host) {
  "use cache";
  cacheTag(`${host}:all`, `${host}:collections`);
  cacheLife({ revalidate: CATALOGUE_REVALIDATE });
  return (await driver()).listPieceSlugs(host);
}

/**
 * Every piece in the shop as a summary, in the owner's order.
 * @param {string} host
 * @returns {Promise<import("./contracts.js").ShelfPiece[]>}
 */
export async function listPieces(host) {
  "use cache";
  cacheTag(`${host}:all`, `${host}:collections`);
  cacheLife({ revalidate: CATALOGUE_REVALIDATE });
  return guard(`pieces for ${host}`, await (await driver()).listPieces(host)) ?? [];
}

/**
 * Live stock for one piece. Never cached.
 * @param {string} host
 * @param {string} pieceSlug
 * @returns {Promise<import("./contracts.js").StockDTO | null>}
 */
export async function getStock(host, pieceSlug) {
  return guard(`stock ${pieceSlug}`, await (await driver()).getStock(host, pieceSlug));
}

/**
 * Where this shop delivers and what each area costs, or null when it can't be ordered from here.
 * The quote is the authority on the fee; this only shows it.
 * @param {string} host
 * @returns {Promise<import("./contracts.js").DeliveryDistrict[] | null>}
 */
export async function getDeliveryAreas(host) {
  "use cache";
  cacheTag(`${host}:all`, `${host}:world`);
  cacheLife({ revalidate: CATALOGUE_REVALIDATE });
  return guard(`delivery areas for ${host}`, (await (await getCheckout())?.areas(host)) ?? null);
}

/**
 * Buying on the site, or null when this deployment can't (only `storefront` can).
 * Never cached.
 * @returns {Promise<import("./contracts.js").Checkout | null>}
 */
export async function getCheckout() {
  return (await driver()).checkout ?? null;
}

/**
 * One order, by the private id in its address. Never cached.
 * @param {string} host
 * @param {string} id
 * @returns {Promise<import("./contracts.js").OrderDTO | null>}
 */
export async function getOrder(host, id) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const order = await (await getCheckout())?.order(host, id);
  return order ? guard("order", order) : null;
}

/**
 * Forget what the driver keeps in memory (POST /api/revalidate, before the tags).
 */
export async function refreshDriver() {
  (await driver()).refresh?.();
}

/**
 * Products hidden from the catalogue and why (dev-only health report).
 * @param {string} host
 * @returns {Promise<import("./contracts.js").CatalogueHealth>}
 */
export async function catalogueHealth(host) {
  const d = await driver();
  return d.catalogueHealth ? d.catalogueHealth(host) : { hidden: [], warnings: [] };
}
