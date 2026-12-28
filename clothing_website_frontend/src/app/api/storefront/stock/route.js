/**
 * GET /api/storefront/stock?piece=<slug>[&piece=<slug>…]   (up to 12)
 *   → { asOf, pieces: { <slug>: { variants: { <id>: { available, status, price } } } } }
 * Live, capped stock. Never cached (BACKEND_INTEGRATION §7). The browser calls
 * this, never Django. A piece the shop doesn't have is left out; when the
 * backend can't answer at all it is a 503, and the page keeps what it shows.
 */

import { getStock } from "@/lib/api-server.js";
import { storeHostOf } from "@/lib/request-host.js";

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
const NO_STORE = { "Cache-Control": "no-store" };
const MAX_PIECES = 12;

/** @param {Request} request */
export async function GET(request) {
  const host = storeHostOf(request);
  if (!host) return Response.json({ error: "unknown_store" }, { status: 404, headers: NO_STORE });

  const slugs = [...new Set(new URL(request.url).searchParams.getAll("piece"))];
  if (slugs.length === 0 || slugs.length > MAX_PIECES || !slugs.every((s) => SLUG.test(s))) {
    return Response.json({ error: "bad_piece" }, { status: 400, headers: NO_STORE });
  }

  const answers = await Promise.allSettled(slugs.map((slug) => getStock(host, slug)));
  if (answers.every((a) => a.status === "rejected")) {
    console.error("[stock] backend unavailable:", /** @type {PromiseRejectedResult} */ (answers[0]).reason?.message);
    return Response.json({ error: "unavailable" }, { status: 503, headers: { ...NO_STORE, "Retry-After": "10" } });
  }
  /** @type {Record<string, { variants: import("@/lib/contracts.js").StockDTO["variants"] }>} */
  const pieces = {};
  answers.forEach((a, i) => {
    if (a.status === "fulfilled" && a.value) pieces[slugs[i]] = { variants: a.value.variants };
  });
  if (Object.keys(pieces).length === 0) return Response.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  return Response.json({ asOf: new Date().toISOString(), pieces }, { headers: NO_STORE });
}
