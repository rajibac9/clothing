/** GET /sitemap.xml, per store: home, visit, the tailor, every collection, every piece with its photo. */

import { getWorld, listCollections, listPieces } from "@/lib/api-server.js";
import { sitemapXml } from "@/lib/seo.js";
import { sized } from "@/ui/img.js";

/** @param {Request} _request @param {{ params: Promise<{ site: string }> }} ctx */
export async function GET(_request, { params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return new Response(null, { status: 503 });
  const [collections, pieces] = await Promise.all([listCollections(site), listPieces(site)]);
  const photo = (/** @type {import("@/lib/contracts.js").ShelfPiece} */ p) => p.image ?? p.cutout;
  const pages = [
    "/",
    "/visit",
    ...(world.rooms?.atelier?.enabled ? ["/atelier"] : []),
    ...collections.map((c) => `/collection/${c.slug}`),
    ...pieces.map((p) => ({ path: `/piece/${p.slug}`, photo: photo(p) ? sized(/** @type {any} */ (photo(p)).url, 1200) : null })),
  ];
  return new Response(sitemapXml(site, pages), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
