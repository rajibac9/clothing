/**
 * Street / visit: every shop, its hours and the ways to reach it, what hangs
 * there (the Rack's stores, ADR 0027), then delivery.
 */

import { getWorld } from "@/lib/api-server.js";
import { rackDepartments } from "@/lib/rack-data.js";
import { DeliveryTable } from "@/sections/DeliveryTable.jsx";
import { VisitCard } from "@/sections/VisitCard.jsx";
import { KindsRail } from "@/sections/rack/KindsRail.jsx";
import { visitMeta } from "@/lib/page-meta.js";
import { shopLd } from "@/lib/seo.js";
import { JsonLd } from "@/ui/JsonLd.jsx";
import styles from "./page.module.css";

/**
 * @param {{ params: Promise<{ site: string }> }} props
 * @returns {Promise<import("next").Metadata>}
 */
export async function generateMetadata({ params }) {
  const world = await getWorld((await params).site);
  return world ? visitMeta(world) : {};
}

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function VisitPage({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return null;
  const kinds = world.story === "c-rack" ? await rackDepartments(site) : [];

  return (
    <main id="main" className={`frame ${styles.visit}`}>
      <h1 className={styles.title}>Same clothes, in person.</h1>
      <div className={styles.cards}>
        {world.locations.map((loc, i) => (
          <VisitCard key={loc.code} world={world} location={loc} primary={i === 0} headingLevel={2} wide />
        ))}
      </div>
      {kinds.length ? (
        <section className={styles.rails} aria-labelledby="before">
          <h2 id="before" className={styles.sub}>
            Look before you come
          </h2>
          <KindsRail kinds={kinds} />
        </section>
      ) : null}
      {world.delivery?.zones.length ? (
        <section className={styles.delivery} aria-labelledby="delivery">
          <h2 id="delivery" className={styles.sub}>
            Or we bring it to you
          </h2>
          <DeliveryTable zones={world.delivery.zones} payFirst={world.commerce.payFirst} />
        </section>
      ) : null}
      <JsonLd data={shopLd(world)} />
    </main>
  );
}
