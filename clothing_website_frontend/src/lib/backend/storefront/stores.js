/**
 * Which stores a `storefront` deployment serves, from STORE_CREDENTIALS_MAP:
 *
 *   {"shop.com.np":{"key":"<key_id>:<secret>","tenant":"<tenant id>"}}
 *
 * One server, many shops: each has its own key, so one shop's key never opens
 * another's data. `tenant` is only for photos: the store's address serves
 * files from that tenant's folder and no other.
 */

/** @typedef {{ key: string, tenant: string }} StoreAccess */

const KEY = /^[\w-]{1,40}:[\w-]{16,200}$/;
const TENANT = /^[0-9a-f-]{36}$/;

/**
 * Entries that are not complete are left out (that shop answers 404) and named
 * in `problems`; a secret is never part of a message.
 * @param {Record<string, string | undefined>} env
 * @returns {{ stores: Map<string, StoreAccess>, problems: string[] }}
 */
export function readStores(env) {
  /** @type {Map<string, StoreAccess>} */
  const stores = new Map();
  /** @type {any} */
  let raw;
  try {
    raw = JSON.parse(env.STORE_CREDENTIALS_MAP || "{}");
  } catch {
    return { stores, problems: ["STORE_CREDENTIALS_MAP is not valid JSON"] };
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return { stores, problems: ["STORE_CREDENTIALS_MAP must be an object of domains"] };
  /** @type {string[]} */
  const problems = [];
  for (const [host, entry] of Object.entries(raw)) {
    const key = entry?.key;
    const tenant = String(entry?.tenant ?? "").toLowerCase();
    if (typeof key !== "string" || !KEY.test(key)) problems.push(`${host}: "key" must be "<key_id>:<secret>"`);
    else if (!TENANT.test(tenant)) problems.push(`${host}: "tenant" must be the tenant's id`);
    else stores.set(host.toLowerCase(), { key, tenant });
  }
  return { stores, problems };
}

/**
 * Next's image resizer reads its originals without saying which address it
 * works for, so there the file itself says it: any tenant served here will do.
 * @param {Map<string, StoreAccess>} stores
 * @param {string[]} path under /media/
 * @returns {string | undefined}
 */
export function mediaTenant(stores, path) {
  return [...stores.values()].find((s) => path[0] === "tenant" && s.tenant === path[1])?.tenant;
}
