/** /shop: everything the shop sells, kind by kind (ADR 0043). */

import Link from "next/link";
import { getWorld } from "@/lib/api-server.js";
import { photoOf, shopMeta } from "@/lib/page-meta.js";
import { shopKinds } from "@/lib/rack-data.js";
import { crumbsLd } from "@/lib/seo.js";
import { kindHref } from "@/sections/rack/departments.js";
import { Hung } from "@/sections/rack/Hung.jsx";
import { ShopTabs } from "@/sections/rack/ShopTabs.jsx";
import { JsonLd } from "@/ui/JsonLd.jsx";
import StoreNotFound from "../not-found.jsx";
import styles from "./shop.module.css";

/** Pieces of each kind shown here: one row on a computer, two on a phone. */
const FEW = 4;

/** Built ahead and complete without JavaScript (ADR 0031). */
export const instant = false;

/** @param {{ params: Promise<{ site: string }> }} props @returns {Promise<import("next").Metadata>} */
export async function generateMetadata({ params }) {
  const { site } = await params;
  const [world, kinds] = await Promise.all([getWorld(site), shopKinds(site)]);
  return world && kinds.length ? shopMeta(world, kinds, photoOf(kinds[0].pieces[0])) : { robots: { index: false } };
}

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function ShopPage({ params }) {
  const { site } = await params;
  const [world, kinds] = await Promise.all([getWorld(site), shopKinds(site)]);
  if (!world || !kinds.length) return <StoreNotFound />;
  const count = kinds.reduce((n, k) => n + k.pieces.length, 0);

  return (
    <main id="main" className={styles.shop}>
      <header className={styles.head}>
        <h1 className={styles.title}>Shop</h1>
        <p className={styles.sum}>
          {count} {count === 1 ? "piece" : "pieces"} in {kinds.length} {kinds.length === 1 ? "kind" : "kinds"}
        </p>
      </header>
      <ShopTabs kinds={kinds} />
      <div className={styles.rows}>
        {kinds.map((k, i) => (
          <section key={k.id} className={styles.kind} aria-labelledby={`all-${k.id}`}>
            <header className={styles.kindHead}>
              <h2 id={`all-${k.id}`} className={styles.kindTitle}>
                {k.name}
              </h2>
              {k.pieces.length > FEW ? (
                <Link href={kindHref(k)} className={styles.all} prefetch={false}>
                  See all {k.pieces.length}
                  <span className="visually-hidden"> {k.name.toLowerCase()}</span>
                </Link>
              ) : null}
            </header>
            <Hung pieces={k.pieces.slice(0, FEW)} stands={k.stands} low={k.wheel} eager={i === 0} vat={world.commerce.vat} level={3} />
          </section>
        ))}
      </div>
      <JsonLd data={crumbsLd(world, [{ name: "Shop", path: "/shop" }])} />
    </main>
  );
}
