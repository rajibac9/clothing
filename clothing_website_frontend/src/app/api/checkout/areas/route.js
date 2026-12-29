/**
 * GET /api/checkout/areas → DeliveryDistrict[]: every district, branch and area
 * this shop sends to. About 50 KB, so only the checkout asks for it.
 */

import { getDeliveryAreas } from "@/lib/api-server.js";
import { storeHostOf } from "@/lib/request-host.js";

/** @param {Request} request */
export async function GET(request) {
  const host = storeHostOf(request);
  try {
    const areas = host ? await getDeliveryAreas(host) : null;
    if (!areas) return Response.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return Response.json(areas, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    console.error(`[checkout] ${host}: areas:`, /** @type {Error} */ (e).message);
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
