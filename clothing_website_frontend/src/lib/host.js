/**
 * Request host → store host. Pure so it can be unit-tested and shared by
 * src/proxy.js (page rewrites) and API route handlers (which are not rewritten).
 */

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
/** Private IPv4 (RFC 1918): a phone on the same Wi-Fi as the dev machine. */
const LAN = /^(10\.\d{1,3}|172\.(1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}$/;
const HOSTNAME = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

/**
 * @typedef {{ kind: "site", host: string } | { kind: "redirect", host: string } | { kind: "invalid" }} HostResult
 */

/**
 * DEV_LAN=1 → private LAN addresses also render DEV_HOST_OVERRIDE (resolveHost).
 * @param {Record<string, string | undefined>} env
 */
export function hostOptions(env) {
  return { lan: env.DEV_LAN === "1" };
}

/**
 * Resolve the store host for a request.
 * - lowercases, strips the port and a trailing dot;
 * - `www.` → redirect to the apex (one canonical host per store);
 * - localhost → `devOverride` (a fixture host) when set;
 * - with `lan` also a private IPv4 address → `devOverride`, so a real phone on
 *   the same Wi-Fi can open the demo stores (reports/device/PHONE_CHECK.md, P1).
 *   Off unless DEV_LAN=1; never set in a deployment.
 * @param {string | null} hostHeader Raw `Host` header.
 * @param {string | undefined} devOverride Value of DEV_HOST_OVERRIDE.
 * @param {{ lan?: boolean }} [opts] `lan`: DEV_LAN=1.
 * @returns {HostResult}
 */
export function resolveHost(hostHeader, devOverride, { lan = false } = {}) {
  if (!hostHeader) return { kind: "invalid" };
  let host = hostHeader.trim().toLowerCase();
  host = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.replace(/:\d+$/, "");
  host = host.replace(/\.$/, "");

  if (LOCAL.has(host) || (lan && LAN.test(host))) {
    return devOverride && HOSTNAME.test(devOverride) ? { kind: "site", host: devOverride } : { kind: "invalid" };
  }
  if (!HOSTNAME.test(host)) return { kind: "invalid" };
  if (host.startsWith("www.")) return { kind: "redirect", host: host.slice(4) };
  return { kind: "site", host };
}
