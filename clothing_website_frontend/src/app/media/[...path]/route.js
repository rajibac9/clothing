/**
 * GET /media/…: this store's uploaded photos and clips (src/lib/media-proxy.js).
 * The proxy leaves /media/ alone (src/proxy.js), and Next's image resizer reads
 * its originals from here too.
 */

import { serveMedia } from "@/lib/media-proxy.js";
import { storeHostOf } from "@/lib/request-host.js";
import { mediaTenant, readStores } from "@/lib/backend/storefront/stores.js";

/** @param {Request} request @param {{ params: Promise<{ path: string[] }> }} ctx */
export async function GET(request, { params }) {
  const { path } = await params;
  const { MEDIA_ORIGIN, ERP_TENANT_ID } = process.env;
  if (process.env.BACKEND_MODE !== "storefront") return serveMedia(request, path, { MEDIA_ORIGIN, ERP_TENANT_ID });
  const { stores } = readStores(process.env);
  const tenant = request.headers.has("host") ? stores.get(storeHostOf(request) ?? "")?.tenant : mediaTenant(stores, path);
  return serveMedia(request, path, { MEDIA_ORIGIN, ERP_TENANT_ID: tenant });
}
