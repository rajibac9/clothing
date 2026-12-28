/** GET /sitemap.xml, per store: home, visit, every collection, every piece. */

import { getWorld, listCollections, listPieceSlugs } from "@/lib/api-server.js";
import { sitemapXml } from "@/lib/seo.js";

/** @param {Request} _request @param {{ params: Promise<{ site: string }> }} ctx */
export async function GET(_request, { params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return new Response(null, { status: 503 });
  const [collections, slugs] = await Promise.all([listCollections(site), listPieceSlugs(site)]);
  const paths = ["/", "/visit", ...collections.map((c) => `/collection/${c.slug}`), ...slugs.map((s) => `/piece/${s}`)];
  return new Response(sitemapXml(site, paths), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
