/**
 * The bar on every page: the shop's name, the rail, visit, bag.
 * Same places for every store; the phrasing is the profile's (BIBLE §10:
 * "Rail" vs "The collection").. In flow, painted in --ink (ADR 0023).
 * The Rack's stores have their own (rack/RackBar.jsx, ADR 0041).
 *
 * Desktop: an editorial masthead. The name is centred in wide caps, the
 * rail and visit sit left, the bag right; an --earth thread runs along the
 * top edge. Phone: name left, links right, the bag as an icon + count.
 * DOM order (mark, then nav: rail → visit → bag) is the same at every size.
 */

import Link from "next/link";
import { Suspense } from "react";
import { BagCount } from "@/features/bag/BagCount.jsx";
import { resolveProfile } from "@/worlds/stories/b-shutter/profiles.js";
import { BarState } from "./BarState.jsx";
import styles from "./SiteBar.module.css";

/**
 * @param {{ world: import("@/worlds/schema.js").World,
 *           rail: import("@/lib/contracts.js").CollectionRef | null }} props
 */
export function SiteBar({ world, rail }) {
  const nav = resolveProfile(world).nav;
  return (
    <header className={styles.bar} data-tone="ink" data-bar>
      <Link href="/" className={styles.mark}>
        {world.brand.name}
      </Link>
      <nav aria-label="Shop" className={styles.nav}>
        {rail ? (
          <Link href={`/collection/${rail.slug}`} className={styles.link}>
            {nav.rail} <span className={styles.count}>{rail.count}</span>
          </Link>
        ) : null}
        <Link href="/visit" className={`${styles.link} ${styles.visit}`}>
          {nav.visit}
        </Link>
        <BagCount label={nav.bag} className={`${styles.link} ${styles.bag}`} labelClassName={styles.bagLabel} badgeClassName={styles.badge} />
      </nav>
      <Suspense fallback={null}>
        <BarState />
      </Suspense>
    </header>
  );
}
