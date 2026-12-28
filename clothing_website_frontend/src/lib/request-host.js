/**
 * Store host for API route handlers (which the proxy does not rewrite).
 * Same rules as the proxy: normalise, then require a host this deployment serves.
 */

import { hostOptions, resolveHost } from "./host.js";
import { knownHosts } from "./sites.js";

/**
 * @param {Request} request
 * @returns {string | null} The store host, or null for unknown, invalid or www hosts.
 */
export function storeHostOf(request) {
  const result = resolveHost(request.headers.get("host"), process.env.DEV_HOST_OVERRIDE, hostOptions(process.env));
  if (result.kind !== "site") return null;
  return knownHosts(process.env).has(result.host) ? result.host : null;
}
