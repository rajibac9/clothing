/**
 * The tailor's room (STORYBOARD B9 "Tailor"): only for stores that enable the
 * atelier (`rooms.atelier.enabled`); everyone else gets the store's 404.
 */

import { notFound } from "next/navigation";
import { getWorld, listCollections } from "@/lib/api-server.js";
import { getPlateSources } from "@/lib/story-plates.js";
import { AtelierTable } from "@/sections/AtelierTable.jsx";
import { PLATES } from "@/worlds/stories/b-shutter/plates.js";

export const metadata = { title: "Tailor" };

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
