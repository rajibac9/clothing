/**
 * `storefront` backend driver: the backend's own website API, one key per
 * store, many stores per deployment (docs/BACKEND_INTEGRATION.md §4).
 *
 * The backend already answers in the contract's shapes; each field is still
 * named here, so one it adds later cannot reach a page by accident. Pages are
 * cached above this (api-server.js). When the backend is down, the last good
 * answer keeps a shop open; stock and checkout are always asked live.
 */

import "server-only";
import { isShape } from "../../garment-kind.js";
import { createStorefrontClient, StorefrontError } from "./http.js";
import { readStores } from "./stores.js";

const SUMMARY = ["id", "slug", "name", "nameNe", "price", "compareAt", "image", "cutout", "worn"];
const PIECE = [
  "id", "slug", "name", "nameNe", "collection", "price", "compareAt", "taxInclusive", "images", "cutout", "worn", "details",
  "sizes", "colours", "preorder", "notes", "media", "seo",
];
const VARIANT = ["id", "sku", "size", "colour", "price", "compareAt", "status", "available"];

/**
 * @param {any} from
 * @param {string[]} keys
 * @returns {any} only these fields; one that is missing is null, never undefined
 */
const pick = (from, keys) => Object.fromEntries(keys.map((k) => [k, from?.[k] ?? null]));
const kindOf = (/** @type {any} */ p) => (isShape(p?.kind) ? p.kind : null);
const list = (/** @type {unknown} */ v) => (Array.isArray(v) ? v : []);
const summary = (/** @type {any} */ p) => ({ ...pick(p, SUMMARY), kind: kindOf(p) });
const piece = (/** @type {any} */ p) => ({ ...pick(p, PIECE), kind: kindOf(p), variants: list(p.variants).map((v) => pick(v, VARIANT)) });
const segment = encodeURIComponent;

/** The backend is unreachable or broken, as opposed to saying no. @param {unknown} e */
const isOutage = (e) => e instanceof StorefrontError && (e.status === undefined || e.status >= 500);

/**
 * @param {Record<string, string | undefined>} env
 * @param {{ fetch?: typeof fetch, now?: () => number }} [deps] Injected in tests.
 * @returns {import("../../contracts.js").Driver}
 */
export function createStorefrontDriver(env, deps = {}) {
  const { stores, problems } = readStores(env);
  for (const p of problems) console.error(`[storefront] ${p}`);
  if (!env.DJANGO_API_BASE_URL) throw new Error("storefront driver: missing env DJANGO_API_BASE_URL");
  if (stores.size === 0) throw new Error("storefront driver: STORE_CREDENTIALS_MAP has no usable store");
  const call = createStorefrontClient({ baseUrl: env.DJANGO_API_BASE_URL, stores, fetch: deps.fetch });
  const now = deps.now ?? Date.now;

  /** Last good answers, for when the backend is down. A 404 forgets. @type {Map<string, unknown>} */
  const good = new Map();
  /** @param {string} host @param {string} path @returns {Promise<any>} */
  async function read(host, path) {
    const key = `${host}/${path}`;
    try {
      const data = await call(host, path);
      if (data === null) good.delete(key);
      else good.set(key, data);
      return data;
    } catch (error) {
      if (!isOutage(error) || !good.has(key)) throw error;
      console.warn(`[storefront] ${host}: keeping the last good answer (${/** @type {Error} */ (error).message})`);
      return good.get(key);
    }
  }

  /**
   * Pieces asked for in the same moment (a whole bag) share one call. Nothing
   * is kept once it answers: stock is never cached.
   * @type {Map<string, { slugs: Set<string>, answer: Promise<any> }>}
   */
  const waiting = new Map();
  /** @param {string} host @param {string} slug */
  function stock(host, slug) {
    let batch = waiting.get(host);
    if (!batch || batch.slugs.size >= 24) {
      /** @type {Set<string>} */
      const slugs = new Set();
      const mine = {
        slugs,
        answer: Promise.resolve().then(() => {
          if (waiting.get(host) === mine) waiting.delete(host);
          return call(host, `stock/?piece=${[...slugs].map(segment).join(",")}`, { live: true });
        }),
      };
      batch = mine;
      waiting.set(host, batch);
    }
    batch.slugs.add(slug);
    return batch.answer;
  }

  return {
    fetchWorld: (host) => read(host, "world/"),

    async listHosts() {
      return [...stores.keys()];
    },

    async listCollections(host) {
      return list(await read(host, "collections/")).map((c) => pick(c, ["slug", "name", "nameNe", "count"]));
    },

    async getCollection(host, slug) {
      const c = await read(host, `collections/${segment(slug)}/`);
      return c && { ...pick(c, ["slug", "name", "nameNe", "description", "image"]), pieces: list(c.pieces).map(summary) };
    },

    async getPiece(host, slug) {
      const p = await read(host, `pieces/${segment(slug)}/`);
      return p && piece(p);
    },

    async listPieceSlugs(host) {
      return list(await read(host, "pieces/")).map((p) => String(p.slug));
    },

    async listPieces(host) {
      return list(await read(host, "pieces/")).map((p) => ({ ...summary(p), category: p.category ?? null }));
    },

    async getStock(host, slug) {
      const found = (await stock(host, slug))?.[slug];
      if (!found) return null;
      const variants = Object.entries(found.variants ?? {}).map(([id, v]) => [id, pick(v, ["available", "status", "price"])]);
      return { asOf: new Date(now()).toISOString(), variants: Object.fromEntries(variants) };
    },

    async catalogueHealth(host) {
      const h = await call(host, "health/");
      const rows = (/** @type {unknown} */ v) => list(v).map((r) => pick(r, ["slug", "reason"]));
      return { hidden: rows(h?.hidden), warnings: rows(h?.warnings) };
    },

    checkout: {
      async areas(host) {
        const branch = (/** @type {any} */ b) => pick(b, ["name", "label", "town", "fee", "at", "areas"]);
        const rows = await read(host, "delivery-areas/");
        return rows && list(rows).map((d) => ({ ...pick(d, ["name", "province", "at", "eta", "cod"]), branches: list(d.branches).map(branch) }));
      },
      quote: (host, body) => call(host, "checkout/quote/", { body, live: true }),
      sendCode: (host, body, shopper) => call(host, "checkout/email/send/", { body, live: true, headers: { "X-Shopper-IP": shopper } }),
      verifyCode: (host, body) => call(host, "checkout/email/verify/", { body, live: true }),
      place: (host, body) => call(host, "checkout/place/", { body, live: true }),
      order: (host, id) => call(host, `orders/${segment(id)}/`, { live: true }),
      payCode: (host, id) => call(host, `orders/${segment(id)}/pay/`, { body: {}, live: true }),
      payCheck: (host, id) => call(host, `orders/${segment(id)}/pay/`, { live: true }),
    },
  };
}
