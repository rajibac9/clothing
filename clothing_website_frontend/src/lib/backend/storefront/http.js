/**
 * HTTP client for the backend's website API, `/api/v1/storefront/` (server-only).
 * Every call says which store it is for and proves it with that store's key.
 * Answers come as `{ success, data }`, refusals as `{ success: false, message, errors: { code } }`.
 */

import "server-only";
import { lane } from "../erp/http.js";

const TIMEOUT_MS = 8_000;
/** Page rebuilds and waiting shoppers queue apart, so a rebuild never holds up a shopper. */
const LANE = 6;
const LIVE_LANE = 24;

export class StorefrontError extends Error {
  /**
   * @param {string} message
   * @param {number} [status] none: the backend did not answer
   * @param {string | null} [code] what went wrong, stable ("sold_out", "bad_code")
   * @param {any} [errors] per-field messages of a refused form
   */
  constructor(message, status, code = null, errors = null) {
    super(message);
    this.name = "StorefrontError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

/**
 * @param {{ baseUrl: string, stores: Map<string, import("./stores.js").StoreAccess>, fetch?: typeof fetch }} options
 */
export function createStorefrontClient({ baseUrl, stores, fetch: fetchImpl = fetch }) {
  const base = new URL("storefront/", baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  const pages = lane(LANE);
  const live = lane(LIVE_LANE);

  /**
   * @param {string} host
   * @param {string} path relative to /storefront/
   * @param {{ body?: unknown, live?: boolean, headers?: Record<string, string> }} [init] a body makes it a POST
   * @returns {Promise<any>} the data, or null for a 404
   */
  return async function call(host, path, { body, live: waiting = false, headers = {} } = {}) {
    const store = stores.get(host);
    if (!store) return null;
    const what = `${body === undefined ? "GET" : "POST"} ${path.split("?")[0]}`;
    return (waiting ? live : pages)(async () => {
      const ask = () =>
        fetchImpl(new URL(path, base), {
          method: body === undefined ? "GET" : "POST",
          headers: {
            ...headers,
            Authorization: `StoreKey ${store.key}`,
            "X-Store-Domain": host,
            Accept: "application/json",
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          redirect: "error",
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: "no-store",
        });
      /** @type {Response} */
      let res;
      try {
        // a kept connection the backend has just closed fails at once: a read asks again, an order never does by itself
        res = await ask().catch((e) => {
          if (body !== undefined || e?.name === "TimeoutError") throw e;
          return new Promise((go) => setTimeout(go, 250)).then(ask);
        });
      } catch (error) {
        const { message, cause } = /** @type {Error & { cause?: { code?: string } }} */ (error);
        throw new StorefrontError(`${what} got no answer (${cause?.code ?? message})`);
      }
      if (res.status === 404) return null;
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const code = json?.errors?.code;
        throw new StorefrontError(String(json?.message ?? `${what} failed (${res.status})`), res.status, typeof code === "string" ? code : null, json?.errors ?? null);
      }
      if (json?.success !== true || !("data" in json)) throw new StorefrontError(`${what}: unexpected answer`, res.status);
      return json.data;
    });
  };
}

/** @typedef {ReturnType<typeof createStorefrontClient>} StorefrontClient */
