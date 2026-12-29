/**
 * What every /api/checkout/* handler does around its one backend call: find the
 * store, refuse other websites' pages and oversized bodies, and turn a refusal
 * into `{ error, message, fields }` the form can show. Never cached.
 */

import "server-only";
import { getCheckout } from "./api-server.js";
import { storeHostOf } from "./request-host.js";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 16 * 1024;

/** @param {number} status @param {string} error @param {Record<string, unknown>} [more] */
const refuse = (status, error, more = {}) => Response.json({ error, ...more }, { status, headers: NO_STORE });

/** A browser names the page a POST comes from; only this store's own pages may order. @param {Request} request */
function fromThisSite(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false; // "null": a sandboxed frame
  }
}

/**
 * Django's `{ phone: ["…"], address: { district: ["…"] } }` as `{ phone: "…", district: "…" }`.
 * @param {unknown} errors
 * @returns {Record<string, string>}
 */
export function flatFields(errors) {
  if (errors === null || typeof errors !== "object" || Array.isArray(errors)) return {};
  return Object.fromEntries(
    Object.entries(errors).flatMap(([field, says]) => {
      const first = Array.isArray(says) ? says[0] : says;
      return typeof first === "string" ? [[field, first]] : Array.isArray(says) ? [] : Object.entries(flatFields(says));
    }),
  );
}

/**
 * The visitor's address, for the limit on emailed codes. The last entry is the
 * one our own web server wrote; anything before it is only what the visitor claims.
 * @param {Request} request
 */
export const shopperAddress = (request) => request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";

/** @param {any} body @returns {{ variant_id: string, quantity: number }[]} the backend checks the values */
export const linesOf = (body) =>
  (Array.isArray(body?.lines) ? body.lines : []).map((/** @type {any} */ l) => ({ variant_id: l?.variant, quantity: l?.quantity }));

/**
 * @param {Request} request
 * @param {(checkout: import("./contracts.js").Checkout, host: string, body: any) => Promise<unknown>} run
 * @returns {Promise<Response>}
 */
export async function checkoutPost(request, run) {
  const host = storeHostOf(request);
  const checkout = host ? await getCheckout() : null;
  if (!host || !checkout) return refuse(404, "not_found");
  if (!fromThisSite(request)) return refuse(403, "other_site");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return refuse(413, "too_large");
  /** @type {unknown} */
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse(400, "bad_json");
  }

  try {
    const data = await run(checkout, host, body);
    return data === null ? refuse(404, "not_found") : Response.json(data, { headers: NO_STORE });
  } catch (e) {
    const { status, code, message, errors } = /** @type {import("./backend/storefront/http.js").StorefrontError} */ (e);
    if (code) return refuse(status ?? 400, code, { message });
    if (status === 400) return refuse(400, "check_form", { fields: flatFields(errors) });
    console.error(`[checkout] ${host}:`, message); // our key, our network or the backend: nothing the shopper can fix
    return refuse(503, "unavailable");
  }
}
