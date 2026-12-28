/**
 * The tailor's room (STORYBOARD B9 "Tailor"): only for stores that enable the
 * atelier (`rooms.atelier.enabled`); everyone else gets the store's 404.
 */

import { notFound } from "next/navigation";
import { getWorld, listCollections } from "@/lib/api-server.js";
import { pageMeta } from "@/lib/page-meta.js";
import { getPlateSources } from "@/lib/story-plates.js";
import { AtelierTable } from "@/sections/AtelierTable.jsx";
import { PLATES } from "@/worlds/stories/b-shutter/plates.js";

/**
 * @param {{ params: Promise<{ site: string }> }} props
 * @returns {Promise<import("next").Metadata>}
 */
export async function generateMetadata({ params }) {
  const world = await getWorld((await params).site);
  if (!world?.rooms?.atelier?.enabled) return {};
  const { city } = world.locations[0];
  return pageMeta(world, { title: `Tailor in ${city}`, description: `The tailor's table at ${world.brand.name}, ${city}. Order on WhatsApp.`, path: "/atelier" });
}

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function AtelierPage({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return null; // the layout already 404s
  if (!world.rooms?.atelier?.enabled) notFound();

  const rail = (await listCollections(site))[0] ?? null;
  const srcs = await getPlateSources(world.story, world.scene?.dressing ?? "concrete", Object.keys(PLATES));

  return (
    <main id="main">
      <AtelierTable
        world={world}
        uid="atelier-room"
        src={srcs.P7}
        headingLevel={1}
        more={rail ? { href: `/collection/${rail.slug}`, label: "What came off this table →" } : null}
      />
    </main>
  );
}
