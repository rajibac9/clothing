/**
 * `erp` backend driver: the live staff ERP API through a read-only service
 * account, server-side only (ADR 0004, BACKEND_INTEGRATION §3). One tenant
 * per deployment; the hosts it serves come from STORE_HOSTS.
 *
 * Calls per fresh catalogue (then memoised 60 s in-process, and the pages on
 * top are ISR-cached 300 s): tenant, settings, categories, products (all
 * pages), warehouses. A piece adds matrix + variants. Stock is one matrix call.
 * A failed refresh keeps the last good catalogue (memo, below).
 */

import "server-only";
import { createClient } from "./http.js";
import { hiddenReason, mapPiece, mapStock, mapSummary, mapWorld } from "./map.js";
import { validatePieceMeta } from "./meta.js";

const MEMO_MS = 60_000;
/** After a failed refresh, keep serving the last good answer and ask again this often. */
const RETRY_MS = 10_000;

/**
 * Tiny in-process memo with single-flight, so a burst of page renders makes
 * one backend round, not one per render. When the backend is slow or down, the
 * last good answer keeps the shop open (stale-if-error); only a process that
 * never had an answer passes the error on. Used for catalogue data, never stock.
 * @template T
 * @param {string} what for the log line
 * @param {() => Promise<T>} load
 * @param {() => number} now
 * @returns {{ get: () => Promise<T>, clear: () => void }}
 */
export function memo(what, load, now) {
  /** @type {{ until: number, value: Promise<T> } | null} */
  let entry = null;
  /** @type {{ value: T } | null} */
  let good = null;
  return {
    get() {
      if (entry && now() <= entry.until) return entry.value;
      const mine = { until: now() + MEMO_MS, value: /** @type {Promise<T>} */ (/** @type {unknown} */ (null)) };
      mine.value = load().then(
        (value) => {
          good = { value };
          return value;
        },
        (error) => {
          if (!good) {
            if (entry === mine) entry = null;
            throw error;
          }
          mine.until = now() + RETRY_MS;
          console.warn(`[erp] ${what}: keeping the last good answer (${error instanceof Error ? error.message : error})`);
          return good.value;
        },
      );
      entry = mine;
      return mine.value;
    },
    /** Ask again next time; the last good answer stays as the fallback. */
    clear() {
      entry = null;
    },
  };
}

/**
 * A category and everything under it: a shop files its kurtis under
 * "Kurtis", and "Women's wear" must show them too.
 * @param {any[]} categories
 * @param {string} id
 * @returns {Set<string>}
 */
export function branchOf(categories, id) {
  const ids = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of categories) {
      if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) {
        ids.add(c.id);
        grew = true;
      }
    }
  }
  return ids;
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {{ fetch?: typeof fetch, now?: () => number }} [deps] Injected in tests.
 * @returns {import("../../contracts.js").Driver}
 */
export function createErpDriver(env, deps = {}) {
  const required = ["DJANGO_API_BASE_URL", "MEDIA_ORIGIN", "ERP_SERVICE_EMAIL", "ERP_SERVICE_PASSWORD", "ERP_TENANT_ID", "STORE_HOSTS"];
  const missing = required.filter((k) => !env[k]);
  if (missing.length) throw new Error(`erp driver: missing env ${missing.join(", ")}`);

  const now = deps.now ?? Date.now;
  const mediaOrigin = /** @type {string} */ (env.MEDIA_ORIGIN);
  const hosts = /** @type {string} */ (env.STORE_HOSTS).split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  const client = createClient({
    baseUrl: /** @type {string} */ (env.DJANGO_API_BASE_URL),
    email: /** @type {string} */ (env.ERP_SERVICE_EMAIL),
    password: /** @type {string} */ (env.ERP_SERVICE_PASSWORD),
    tenantId: /** @type {string} */ (env.ERP_TENANT_ID),
    fetch: deps.fetch,
    now,
  });

  /** This deployment serves one tenant; any other host has no data here. */
  const serves = (/** @type {string} */ host) => hosts.includes(host);

  const tenant = memo("tenant", () => client.get("tenants/current/"), now);

  const settings = memo("settings", async () => {
    const [ecommerce, tax] = await Promise.all([client.get("settings/ecommerce/"), client.get("settings/tax/")]);
    return /** @type {import("./map.js").StoreSettings} */ ({ ecommerce, tax });
  }, now);

  /** The e-commerce warehouse: fashion_space.commerce.warehouse_id, else the default; never transit. */
  const warehouseId = memo("warehouse", async () => {
    const [current, warehouses] = await Promise.all([tenant.get(), client.getAll("warehouses/", { is_active: "true" })]);
    const chosen = current?.tenant?.settings?.fashion_space?.commerce?.warehouse_id;
    const usable = warehouses.filter((w) => w.warehouse_type !== "transit");
    const pick = chosen ? usable.find((w) => w.id === chosen) : usable.find((w) => w.is_default);
    if (!pick) throw new Error("erp driver: no usable e-commerce warehouse (set fashion_space.commerce.warehouse_id or a default warehouse)");
    return /** @type {string} */ (pick.id);
  }, now);

  /** Active products + categories, split into visible and hidden-with-reason. */
  const catalogue = memo("catalogue", async () => {
    const [s, products, categories] = await Promise.all([
      settings.get(),
      client.getAll("products/", { status: "active" }),
      client.getAll("categories/", { is_active: "true" }),
    ]);
    /** @type {any[]} */
    const visible = [];
    /** @type {{ slug: string, reason: string }[]} */
    const hidden = [];
    for (const p of products) {
      const reason = hiddenReason(p, s, validatePieceMeta(p.metadata).meta);
      if (reason) hidden.push({ slug: String(p.slug), reason });
      else visible.push(p);
    }
    const bySlug = new Map(visible.map((p) => [p.slug, p]));
    const categoryById = new Map(categories.map((c) => [c.id, c]));
    /** @param {string} id the pieces of a category and of its sub-categories */
    const piecesOf = (id) => {
      const ids = branchOf(categories, id);
      return visible.filter((p) => ids.has(p.category_id));
    };
    return { settings: s, visible, hidden, bySlug, categories, categoryById, piecesOf };
  }, now);

  /** The shop itself: brand, branches, owner settings. */
  const shop = memo("shop", async () => {
    const [current, business, settingsBusiness, s, branches] = await Promise.all([
      tenant.get(),
      // 404 when the tenant has no profile yet; any other failure is a failure
      client.get("business/").catch((e) => {
        if (e?.status === 404) return null;
        throw e;
      }),
      client.get("settings/business/"),
      settings.get(),
      client.getAll("branches/", { is_active: "true" }),
    ]);
    return { tenant: current?.tenant, business, settingsBusiness, ecommerce: s.ecommerce, tax: s.tax, branches };
  }, now);

  /** @type {Map<string, Promise<any>>} */
  const matrices = new Map();
  /** @type {Map<string, import("../../contracts.js").PieceDTO>} */
  const lastPieces = new Map();

  /** @param {string} productId @param {boolean} live */
  const loadMatrix = async (productId, live) =>
    client.get(`products/${productId}/matrix/`, { warehouse: await warehouseId.get() }, { live });
  /**
   * Shoppers asking for the same piece at the same moment share one backend
   * call. Nothing is kept once it answers: stock is never cached.
   * @param {string} productId
   */
  const liveMatrix = (productId) => {
    const running = matrices.get(productId);
    if (running) return running;
    const call = loadMatrix(productId, true).finally(() => matrices.delete(productId));
    matrices.set(productId, call);
    return call;
  };

  return {
    async fetchWorld(host) {
      if (!serves(host)) return null;
      return mapWorld({ host, mediaOrigin, ...(await shop.get()) });
    },

    refresh() {
      for (const m of [tenant, settings, warehouseId, catalogue, shop]) m.clear();
    },

    async listHosts() {
      return hosts;
    },

    async listCollections(host) {
      if (!serves(host)) return [];
      const cat = await catalogue.get();
      return cat.categories
        .map((c) => ({
          slug: String(c.slug),
          name: String(c.name),
          nameNe: null,
          count: cat.piecesOf(c.id).length,
        }))
        .filter((c) => c.count > 0);
    },

    async getCollection(host, slug) {
      if (!serves(host)) return null;
      const cat = await catalogue.get();
      const c = cat.categories.find((x) => x.slug === slug);
      if (!c) return null;
      return {
        slug: String(c.slug),
        name: String(c.name),
        nameNe: null,
        description: c.description || null,
        image: null, // Category.image is an unvetted external URL; not shown until it passes the media allow-list
        pieces: cat.piecesOf(c.id).map((p) => mapSummary(p, mediaOrigin)),
      };
    },

    async getPiece(host, slug) {
      if (!serves(host)) return null;
      const cat = await catalogue.get();
      const product = cat.bySlug.get(slug);
      if (!product) return null;
      /** @type {any} */ let matrix;
      /** @type {any[]} */ let variantRows;
      try {
        [matrix, variantRows] = await Promise.all([loadMatrix(product.id, false), client.getAll(`products/${product.id}/variants/`)]);
      } catch (error) {
        // the page as it last was, if there is one; its dock asks for live stock on its own
        const last = lastPieces.get(slug);
        if (!last) throw error;
        console.warn(`[erp] ${slug}: keeping the last good page (${error instanceof Error ? error.message : error})`);
        return last;
      }
      const category = cat.categoryById.get(product.category_id);
      const { piece, reason } = mapPiece({
        product,
        matrix,
        variantRows,
        category: category ? { slug: String(category.slug), name: String(category.name) } : null,
        mediaOrigin,
        settings: cat.settings,
      });
      if (reason) console.warn(`[erp] ${slug} hidden: ${reason}`);
      if (piece) lastPieces.set(slug, piece);
      else lastPieces.delete(slug);
      return piece;
    },

    async listPieceSlugs(host) {
      if (!serves(host)) return [];
      return (await catalogue.get()).visible.map((p) => String(p.slug));
    },

    async listPieces(host) {
      if (!serves(host)) return [];
      const cat = await catalogue.get();
      return cat.visible.map((p) => ({ ...mapSummary(p, mediaOrigin), category: cat.categoryById.get(p.category_id)?.name ?? null }));
    },

    async getStock(host, pieceSlug) {
      if (!serves(host)) return null;
      const product = (await catalogue.get()).bySlug.get(pieceSlug);
      if (!product) return null;
      return mapStock(await liveMatrix(product.id), new Date(now()).toISOString());
    },

    async catalogueHealth(host) {
      if (!serves(host)) return { hidden: [], warnings: [] };
      const cat = await catalogue.get();
      const warnings = cat.visible.flatMap((p) =>
        validatePieceMeta(p.metadata).problems.map((reason) => ({ slug: String(p.slug), reason: `metadata: ${reason}` })),
      );
      return { hidden: cat.hidden, warnings };
    },
  };
}
