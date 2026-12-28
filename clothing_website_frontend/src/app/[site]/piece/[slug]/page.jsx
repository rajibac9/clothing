/**
 * Plinth: one piece, its full dock on the first screen, details below.
 * Deep links start here (no shutter).
 */

import { notFound } from "next/navigation";
import StoreNotFound from "../../not-found.jsx";
import { getPiece, getWorld, listPieceSlugs } from "@/lib/api-server.js";
import { formatNPR } from "@/lib/npr.js";
import { pieceLd, shareImage } from "@/lib/seo.js";
import { PieceDetails } from "@/sections/PieceDetails.jsx";
import { sameRail } from "@/lib/rack-data.js";
import { SameRail } from "@/sections/rack/SameRail.jsx";
import { Station } from "@/sections/Station.jsx";
import { JsonLd } from "@/ui/JsonLd.jsx";

/** Cache Components needs ≥ 1 param; an empty store prerenders a 404 placeholder. */
const NONE = "__none__";

/**
 * @param {{ params: { site: string } }} props
 * @returns {Promise<{ slug: string }[]>}
 */
export async function generateStaticParams({ params }) {
  const slugs = await listPieceSlugs(params.site);
  return (slugs.length ? slugs : [NONE]).map((slug) => ({ slug }));
}

/**
 * @param {{ params: Promise<{ site: string, slug: string }> }} props
 * @returns {Promise<import("next").Metadata>}
 */
export async function generateMetadata({ params }) {
  const { site, slug } = await params;
  const piece = slug === NONE ? null : await getPiece(site, slug);
  if (!piece) return { robots: { index: false } };
  const title = piece.seo.title ?? piece.name;
  const description = piece.seo.description ?? piece.notes.plinth ?? undefined;
  const photo = shareImage(piece);
  return {
    title,
    description,
    alternates: { canonical: `/piece/${slug}` },
    // most orders start as a link sent on WhatsApp or Viber: it shows the piece and its price
    openGraph: { type: "website", title: `${title} · ${formatNPR(piece.price)}`, description, url: `/piece/${slug}`, images: photo ? [photo] : undefined },
  };
}

/** @param {{ params: Promise<{ site: string, slug: string }> }} props */
export default async function PiecePage({ params }) {
  const { site, slug } = await params;
  if (slug === NONE) notFound();
  const [world, piece] = await Promise.all([getWorld(site), getPiece(site, slug)]);
  if (!world) notFound();
  // sold out for good, or a typo: rendered here, so it is there without JavaScript too (noindex above)
  if (!piece) return <StoreNotFound />;

  return (
    <main id="main">
      <Station piece={piece} world={world} host={site} indexLabel={piece.collection?.name ?? null} onPiecePage priority />
      <PieceDetails piece={piece} world={world} />
      <SameRail rail={await sameRail(site, piece)} />
      <JsonLd data={pieceLd(piece, world)} />
    </main>
  );
}
