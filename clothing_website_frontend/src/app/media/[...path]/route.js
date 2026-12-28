/**
 * GET /media/…: this store's uploaded photos and clips (src/lib/media-proxy.js).
 * The proxy leaves /media/ alone (src/proxy.js), and Next's image resizer reads
 * its originals from here too.
 */

import { serveMedia } from "@/lib/media-proxy.js";

/** @param {Request} request @param {{ params: Promise<{ path: string[] }> }} ctx */
export async function GET(request, { params }) {
  return serveMedia(request, (await params).path, process.env);
}
