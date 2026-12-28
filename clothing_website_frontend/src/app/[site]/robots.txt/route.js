/** GET /robots.txt, per store (the proxy adds the host). */

import { getWorld } from "@/lib/api-server.js";
import { robotsTxt } from "@/lib/seo.js";

/** @param {Request} _request @param {{ params: Promise<{ site: string }> }} ctx */
export async function GET(_request, { params }) {
  const world = await getWorld((await params).site);
  if (!world) return new Response("User-agent: *\nDisallow: /\n", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(robotsTxt(world), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
