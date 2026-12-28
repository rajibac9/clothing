/**
 * POST /api/bag/summary  { lines: [{ piece, variant, quantity }], zone?: "valley" }
 * Read-only: prices, names and the total are computed on the server, so the
 * client never adds money (CLAUDE.md product rules). Never cached.
 */

import { getWorld } from "@/lib/api-server.js";
import { deliveryFor, parseBag, summariseBag } from "@/lib/bag.js";
import { storeHostOf } from "@/lib/request-host.js";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 8 * 1024;

/** @param {Request} request */
export async function POST(request) {
  const host = storeHostOf(request);
  if (!host) return Response.json({ error: "unknown_store" }, { status: 404, headers: NO_STORE });

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return Response.json({ error: "too_large" }, { status: 413, headers: NO_STORE });

  /** @type {unknown} */
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400, headers: NO_STORE });
  }

  const parsed = parseBag(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400, headers: NO_STORE });

  try {
    const summary = await summariseBag(host, parsed.lines);
    const zones = parsed.zone ? (await getWorld(host))?.delivery?.zones : undefined;
    return Response.json({ ...summary, delivery: deliveryFor(summary.total, zones, parsed.zone) }, { headers: NO_STORE });
  } catch (error) {
    console.error("[bag] backend unavailable:", error instanceof Error ? error.message : error);
    return Response.json({ error: "unavailable" }, { status: 503, headers: { ...NO_STORE, "Retry-After": "10" } });
  }
}
