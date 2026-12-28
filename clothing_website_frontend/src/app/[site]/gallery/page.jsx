/**
 * /gallery: the scenario A "Gallery" (ADR 0019). For a store whose home is
 * the Gallery (world.story "a-gallery", ADR 0020) this is a redirect to home,
 * so there is one address for it; for the others it is the side-by-side demo.
 * Not indexed while it is a demo.
 */

import { notFound, redirect } from "next/navigation";
import { getWorld } from "@/lib/api-server.js";
import { getGalleryT0 } from "@/lib/gallery-t0.js";
import { galleryPieces } from "@/lib/gallery-pieces.js";
import { GalleryWalk } from "@/sections/GalleryWalk.jsx";

export const metadata = { title: "The Gallery", robots: { index: false } };

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function GalleryPage({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return null; // the layout already 404s
  if (world.story === "a-gallery") redirect("/");
  if (!world.demo) notFound(); // a preview for demo stores, not a page of a real shop

  const { pieces, rail } = await galleryPieces(site);
  if (pieces.length === 0) notFound();
  const t0 = await getGalleryT0(world);

  return (
    <main id="main">
      <GalleryWalk world={world} host={site} pieces={pieces} rail={rail} t0={t0} />
    </main>
  );
}
