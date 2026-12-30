/**
 * Home: the store's story (world.story, ADR 0020). "c-rack" → the Rack, one
 * rail per kind of garment (ADR 0023). "a-gallery" → the Gallery
 * walk (ADR 0019) with its baked T0 stills; otherwise the Shutter walk (M3,
 * placeholder plates). Data in, manifest-driven
 * blocks out (src/sections/HomeWalk.jsx). The store's archetype picks the
 * profile (walk order, rail stations, threshold; BIBLE §10). Station pieces
 * skip anything the wide-garment rule keeps off stations; a store with fewer
 * pieces simply has fewer blocks.
 */

import { getCollection, getPiece, getWorld, listCollections, listPieces } from "@/lib/api-server.js";
import { homeMeta, photoOf } from "@/lib/page-meta.js";
import { getPlateSources } from "@/lib/story-plates.js";
import { getGalleryT0 } from "@/lib/gallery-t0.js";
import { galleryPieces } from "@/lib/gallery-pieces.js";
import { rackDepartments, wornPieces } from "@/lib/rack-data.js";
import { siteLd } from "@/lib/seo.js";
import { RackHome } from "@/sections/rack/RackHome.jsx";
import { GalleryWalk } from "@/sections/GalleryWalk.jsx";
import { HomeWalk } from "@/sections/HomeWalk.jsx";
import { resolveBeats } from "@/worlds/stories/b-shutter/beats.js";
import { PLATES } from "@/worlds/stories/b-shutter/plates.js";
import { railStations, resolveProfile } from "@/worlds/stories/b-shutter/profiles.js";
import { JsonLd } from "@/ui/JsonLd.jsx";
import { stationFit } from "@/worlds/stories/b-shutter/stations.js";

/**
 * @param {{ params: Promise<{ site: string }> }} props
 * @returns {Promise<import("next").Metadata>}
 */
export async function generateMetadata({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return {};
  const [departments, collections, pieces] = await Promise.all([world.story === "c-rack" ? rackDepartments(site) : [], listCollections(site), listPieces(site)]);
  const kinds = departments.length ? departments.map((d) => d.name) : collections.map((c) => c.name);
  const hero = pieces.find((p) => p.slug === world.heroPiece) ?? pieces.find((p) => p.image);
  return homeMeta(world, kinds, photoOf(hero));
}

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function Home({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return null; // the layout already 404s

  if (world.story === "c-rack") {
    const [departments, looks] = await Promise.all([rackDepartments(site), wornPieces(site)]);
    // an empty catalogue has nothing to hang: it gets the Shutter, never an empty rail
    if (departments.length > 0) {
      return (
        <main id="main">
          <JsonLd data={siteLd(world)} />
          <RackHome world={world} host={site} departments={departments} looks={looks} />
        </main>
      );
    }
  }

  if (world.story === "a-gallery") {
    const { pieces, rail } = await galleryPieces(site);
    // a store with no photographed piece yet has nothing to hang: it gets the Shutter, never an empty wall
    if (pieces.length > 0) {
      const t0 = await getGalleryT0(world);
      return (
        <main id="main">
          <JsonLd data={siteLd(world)} />
          <GalleryWalk world={world} host={site} pieces={pieces} rail={rail} t0={t0} />
        </main>
      );
    }
  }

  const profile = resolveProfile(world);

  const ref = (await listCollections(site))[0] ?? null;
  const collection = ref ? await getCollection(site, ref.slug) : null;
  const onStation = (/** @type {import("@/lib/contracts.js").PieceDTO | null} */ p) =>
    p && stationFit(p.cutout) !== "off-station" ? p : null;

  const hero =
    onStation(world.heroPiece ? await getPiece(site, world.heroPiece) : null) ??
    onStation(collection?.pieces[0] ? await getPiece(site, collection.pieces[0].slug) : null);

  /** @type {import("@/lib/contracts.js").PieceDTO[]} */
  const rail = [];
  for (const summary of collection?.pieces ?? []) {
    if (rail.length >= railStations(profile.walk)) break;
    if (summary.slug === hero?.slug) continue;
    const piece = onStation(await getPiece(site, summary.slug));
    if (piece) rail.push(piece);
  }

  const blocks = resolveBeats(profile.walk, {
    hero,
    rail,
    heroHasDetails: (hero?.details.length ?? 0) > 0,
    hasIndex: (collection?.pieces.length ?? 0) > 0,
    hasShop: world.locations.length > 0,
    hasAtelier: world.rooms?.atelier?.enabled === true,
  });

  // real plates when an approved manifest is deployed; placeholders otherwise (ADR 0016)
  const plateSrcs = await getPlateSources(world.story, world.scene?.dressing ?? "concrete", Object.keys(PLATES));

  return (
    <main id="main">
      <JsonLd data={siteLd(world)} />
      <HomeWalk
        blocks={blocks}
        world={world}
        host={site}
        hero={hero}
        collection={collection}
        plateSrcs={plateSrcs}
        threshold={profile.threshold}
      />
    </main>
  );
}
