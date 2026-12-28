/**
 * Verifies POST /api/revalidate (BACKEND_INTEGRATION §7, BACKEND_UPGRADE 1.2).
 *
 *   X-Signature: sha256=<hex HMAC-SHA256 of "<timestamp>.<raw body>" with REVALIDATE_SECRET>
 *   X-Timestamp: <unix seconds>
 *   { "tags": ["world" | "collections" | "collection:<slug>" | "piece:<slug>" | "all"] }
 *
 * Tags are short names; the store's host is added here from the request, so a
 * caller can only ever refresh the store it is talking to.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const WINDOW_S = 300;
const TAG = /^(?:world|collections|all|(?:collection|piece):[a-z0-9][a-z0-9-]{0,119})$/;
export const MAX_TAGS = 100;

/**
 * @param {string} secret @param {string} timestamp @param {string} body
 * @returns {string} hex
 */
export function sign(secret, timestamp, body) {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

/**
 * @param {{ secret: string | undefined, signature: string | null, timestamp: string | null, body: string, now?: number }} input
 * @returns {{ ok: true, tags: string[] } | { ok: false, status: number, error: string }}
 */
export function verifyRevalidate({ secret, signature, timestamp, body, now = Date.now() }) {
  if (!secret || secret.length < 16) return { ok: false, status: 404, error: "not_found" }; // not set up: say nothing
  const seconds = /^\d{10}$/.test(timestamp ?? "") ? Number(timestamp) : NaN;
  const given = /^sha256=([0-9a-f]{64})$/.exec(signature ?? "")?.[1];
  const good =
    given !== undefined &&
    Math.abs(now / 1000 - seconds) <= WINDOW_S &&
    timingSafeEqual(Buffer.from(given, "hex"), Buffer.from(sign(secret, String(timestamp), body), "hex"));
  if (!good) return { ok: false, status: 401, error: "bad_signature" };

  let tags;
  try {
    tags = JSON.parse(body)?.tags;
  } catch {
    return { ok: false, status: 400, error: "bad_json" };
  }
  if (!Array.isArray(tags) || tags.length === 0 || tags.length > MAX_TAGS || !tags.every((t) => typeof t === "string" && TAG.test(t))) {
    return { ok: false, status: 400, error: "bad_tags" };
  }
  return { ok: true, tags: [...new Set(tags)] };
}
