/**
 * The bar on every page: the shop's name, the rail, visit, bag.
 * Same places for every store; the phrasing is the profile's (BIBLE §10:
 * "Rail" vs "The collection").
 *
 * The Rack's stores (ADR 0027): Shop opens the kinds, hung on a bar (a native
 * popover, so it works without JavaScript); Visit says whether the shop is
 * open; the bar stays in reach on every page but the home, where the kinds nav
 * stays instead (ADR 0026). Other stores: in flow, painted in --ink (ADR 0023).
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
import { KindsRail } from "./rack/KindsRail.jsx";
import styles from "./SiteBar.module.css";

/**
 * @param {{ world: import("@/worlds/schema.js").World,
 *           rail: import("@/lib/contracts.js").CollectionRef | null,
 *           departments?: import("@/lib/rack-data.js").StockedDepartment[] | null }} props
 */
export function SiteBar({ world, rail, departments = null }) {
  const nav = resolveProfile(world).nav;
  const onRack = world.story === "c-rack"; // its rails are the home page (ADR 0023)
  return (
    <header className={styles.bar} data-tone={onRack ? undefined : "ink"} data-bar>
      <Link href="/" className={styles.mark}>
        {world.brand.name}
      </Link>
      <nav aria-label="Shop" className={styles.nav}>
        {onRack ? (
          <>
            <button type="button" className={`${styles.link} ${styles.shop}`} popoverTarget="shop-menu">
              Shop
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2 4.25 6 8l4-3.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
            {/* a browser without popovers */}
            <Link href="/#rails" className={`${styles.link} ${styles.plain}`}>
              Shop
            </Link>
          </>
        ) : rail ? (
          <Link href={`/collection/${rail.slug}`} className={styles.link}>
            {nav.rail} <span className={styles.count}>{rail.count}</span>
          </Link>
        ) : null}
        <Link href="/visit" className={`${styles.link} ${styles.visit}`}>
          {nav.visit}
          {onRack ? (
            <span className={styles.now} aria-hidden="true">
              <span data-when="open">
                Open until <span className="clock-until" />
              </span>
              <span data-when="closed-later">
                Opens <span className="clock-opens" />
              </span>
            </span>
          ) : null}
        </Link>
        <BagCount label={nav.bag} className={`${styles.link} ${styles.bag}`} labelClassName={styles.bagLabel} badgeClassName={styles.badge} />
      </nav>
      {onRack && departments?.length ? (
        <nav id="shop-menu" popover="auto" className={styles.menu} aria-label="Shop by kind">
          <KindsRail kinds={departments} />
        </nav>
      ) : null}
      <Suspense fallback={null}>
        <BarState />
      </Suspense>
    </header>
  );
}
