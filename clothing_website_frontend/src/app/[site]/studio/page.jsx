/**
 * /studio: preview of the Studio redesign (ADR 0021) for any store, beside
 * its current home. Not indexed while it is a preview.
 */

import { notFound } from "next/navigation";
import { getWorld } from "@/lib/api-server.js";
import { studioData } from "@/lib/studio-data.js";
import { StudioHome } from "@/sections/studio/StudioHome.jsx";

export const metadata = { title: "Studio", robots: { index: false } };

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function StudioPage({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return null; // the layout already 404s
  if (!world.demo) notFound(); // a preview for demo stores, not a page of a real shop
  const data = await studioData(site);
  if (!data || data.rail.length === 0) notFound();

  return (
    <main id="main">
      <StudioHome world={world} host={site} data={data} />
    </main>
  );
}
