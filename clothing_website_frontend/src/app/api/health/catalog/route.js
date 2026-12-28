/**
 * GET /api/health/catalog: dev-only report of products hidden from the
 * catalogue and why (not published, not tax-inclusive, invalid metadata).
 * Returns 404 in production so it never exposes catalogue internals.
 */

import { catalogueHealth } from "@/lib/api-server.js";
import { storeHostOf } from "@/lib/request-host.js";

/** @param {Request} request */
export async function GET(request) {
  if (process.env.NODE_ENV === "production") return new Response(null, { status: 404 });
  const host = storeHostOf(request);
  if (!host) return Response.json({ error: "unknown_store" }, { status: 404 });
  return Response.json({ host, mode: process.env.BACKEND_MODE ?? "fixtures", ...(await catalogueHealth(host)) }, {
    headers: { "Cache-Control": "no-store" },
  });
}
