/** GET /icon.svg: the tab icon, in the store's own colours. */

import { getWorld } from "@/lib/api-server.js";
import { iconSvg } from "@/lib/seo.js";

/** @param {Request} _request @param {{ params: Promise<{ site: string }> }} ctx */
export async function GET(_request, { params }) {
  const world = await getWorld((await params).site);
  if (!world) return new Response(null, { status: 404 });
  return new Response(iconSvg(world), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
}
