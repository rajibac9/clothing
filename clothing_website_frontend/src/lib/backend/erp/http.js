/**
 * HTTP client for the staff ERP API (server-only).
 *
 * Facts from the backend (audited 2026-12-20, see BACKEND_INTEGRATION §3):
 * - POST auth/login/ → { success, data: { access } }; access JWT lives 15 min,
 *   no expiry field, so we read the `exp` claim. Login is throttled 10/min per IP.
 *   We re-login shortly before expiry (≈ 4/hour) instead of juggling the
 *   rotating HttpOnly refresh cookie.
 * - Single objects come wrapped { success, message, data }; paginated lists
 *   come RAW { count, next, previous, results }; some arrays come bare.
 * - Every tenant call needs `Authorization: Bearer` and `X-Tenant-ID: <public_id>`.
 */

import "server-only";

/** Re-login this long before the token expires. */
const EXPIRY_MARGIN_MS = 60_000;
const TIMEOUT_MS = 8_000;
const MAX_PAGES = 50;
/** Calls in the air at once: a page rebuild must not flood the staff ERP… */
const LANE = 6;
/** …nor make a shopper's live stock wait behind it, so stock has its own lane. */
const LIVE_LANE = 12;

/**
 * At most `size` calls at a time; the rest wait their turn.
 * @param {number} size
 */
export function lane(size) {
  let busy = 0;
  /** @type {(() => void)[]} */
  const queue = [];
  /** @template T @param {() => Promise<T>} work @returns {Promise<T>} */
  return async (work) => {
    if (busy >= size) await new Promise((go) => queue.push(() => go(undefined)));
    else busy++;
    try {
      return await work();
    } finally {
      const next = queue.shift();
      if (next) next(); // hands its place over, so `busy` stays the same
      else busy--;
    }
  };
}

export class ErpError extends Error {
  /**
   * @param {string} message
   * @param {number} [status]
   */
  constructor(message, status) {
    super(message);
    this.name = "ErpError";
    this.status = status;
  }
}

/**
 * Unwrap the `{ success, data }` envelope when present.
 * @param {any} json
 * @returns {any}
 */
export function unwrap(json) {
  if (json && typeof json === "object" && !Array.isArray(json) && "success" in json && "data" in json) return json.data;
  return json;
}

/**
 * Read the `exp` claim (seconds) from a JWT without verifying it; the backend
 * verifies, we only schedule the next login.
 * @param {string} jwt
 * @returns {number | null} Expiry in ms since epoch.
 */
export function jwtExpiry(jwt) {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * @typedef {{
 *   baseUrl: string, email: string, password: string, tenantId: string,
 *   fetch?: typeof fetch, now?: () => number
 * }} ClientOptions
 */

/**
 * @param {ClientOptions} options
 */
export function createClient({ baseUrl, email, password, tenantId, fetch: fetchImpl = fetch, now = Date.now }) {
  const base = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  /** @type {{ token: string, expiresAt: number } | null} */
  let session = null;
  /** @type {Promise<string> | null} */
  let inFlight = null;

  const catalogue = lane(LANE);
  const live = lane(LIVE_LANE);

  /** Single-flight login. @returns {Promise<string>} */
  function login() {
    inFlight ??= (async () => {
      try {
        const ask = () =>
          fetchImpl(new URL("auth/login/", base), {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ email, password }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
            cache: "no-store",
          });
        let res = await ask();
        // `next build` renders in several processes, each with its own login; a build can wait out the throttle, a shopper can't
        if (res.status === 429 && process.env.NEXT_PHASE === "phase-production-build") {
          const wait = Math.min(60, Number(res.headers.get("retry-after")) || 60);
          console.warn(`[erp] login throttled; the build waits ${wait} s`);
          await new Promise((go) => setTimeout(go, wait * 1000));
          res = await ask();
        }
        if (!res.ok) throw new ErpError(`login failed (${res.status})`, res.status);
        const token = unwrap(await res.json())?.access;
        if (typeof token !== "string") throw new ErpError("login response has no access token");
        session = { token, expiresAt: jwtExpiry(token) ?? now() + 14 * 60_000 };
        return token;
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  }

  /** @returns {Promise<string>} */
  async function token() {
    if (session && now() < session.expiresAt - EXPIRY_MARGIN_MS) return session.token;
    return login();
  }

  /**
   * @param {URL} url
   * @param {boolean} retried
   * @returns {Promise<any>}
   */
  async function request(url, retried = false) {
    if (url.origin !== base.origin) throw new ErpError(`refusing to call foreign origin ${url.origin}`);
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${await token()}`, "X-Tenant-ID": tenantId, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.status === 401 && !retried) {
      session = null;
      return request(url, true);
    }
    if (!res.ok) throw new ErpError(`GET ${url.pathname} failed (${res.status})`, res.status);
    return unwrap(await res.json());
  }

  /**
   * @param {string} path Relative to the API root, e.g. "products/".
   * @param {Record<string, string>} [query]
   */
  function urlFor(path, query = {}) {
    const url = new URL(path, base);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    return url;
  }

  return {
    /**
     * One object or bare array.
     * @param {string} path
     * @param {Record<string, string>} [query]
     * @param {{ live?: boolean }} [opts] live: a shopper is waiting for it
     */
    get: (path, query, opts) => (opts?.live ? live : catalogue)(() => request(urlFor(path, query))),

    /**
     * Every page of a paginated list, following `next` (same origin only).
     * @param {string} path
     * @param {Record<string, string>} [query]
     * @returns {Promise<any[]>}
     */
    async getAll(path, query = {}) {
      /** @type {any[]} */
      const out = [];
      /** @type {URL | null} */
      let url = urlFor(path, { page_size: "100", ...query });
      for (let page = 0; url && page < MAX_PAGES; page++) {
        /** @type {URL} */
        const at = url;
        /** @type {any} */
        const data = await catalogue(() => request(at));
        if (Array.isArray(data)) return [...out, ...data];
        if (!data || !Array.isArray(data.results)) throw new ErpError(`${path}: unexpected list shape`);
        out.push(...data.results);
        url = data.next ? new URL(data.next) : null;
      }
      if (url) throw new ErpError(`${path}: more than ${MAX_PAGES} pages`);
      return out;
    },
  };
}

/** @typedef {ReturnType<typeof createClient>} ErpClient */
