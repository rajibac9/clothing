/**
 * Which hosts this deployment serves. Checked in the proxy so an unknown or
 * spoofed Host header never reaches the backend or the render cache.
 *
 * Every backend mode already carries a host list in deployment config:
 * - fixtures: the fixture worlds;
 * - erp: STORE_HOSTS (comma-separated; the one tenant's domains);
 * - storefront (M7): the keys of STORE_CREDENTIALS_MAP.
 */

import { fixtureHosts } from "../worlds/index.js";

/**
 * @param {Record<string, string | undefined>} env
 * @returns {Set<string>}
 */
export function knownHosts(env) {
  const mode = env.BACKEND_MODE ?? "fixtures";
  if (mode === "fixtures") return new Set(fixtureHosts());
  if (mode === "erp") {
    return new Set((env.STORE_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean));
  }
  if (mode === "storefront") {
    try {
      return new Set(Object.keys(JSON.parse(env.STORE_CREDENTIALS_MAP ?? "{}")).map((h) => h.toLowerCase()));
    } catch {
      return new Set();
    }
  }
  return new Set();
}
