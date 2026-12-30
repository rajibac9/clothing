/**
 * The bar of a Rack store, on every page (ADR 0041): what a shopper wants to know
 * first (cash on delivery, how soon, is it open) on one painted line, then the name,
 * the way to the clothes, and the bag.
 *
 * Shop opens the closet's kinds, hung on a bar (a native popover, so it works
 * without JavaScript; ADR 0027), and its own two doors open with it. The bar stays in
 * reach on inner pages; on the home the kinds take over (ADR 0026). The logo is the shop's
 * mark and its name; a kind goes to its rail on the home and to its own page elsewhere (ADR 0043).
 */

import Link from "next/link";
import { Suspense } from "react";
import { BagCount } from "@/features/bag/BagCount.jsx";
import { waLink } from "@/lib/whatsapp.js";
import { Mark } from "@/ui/Mark.jsx";
import { WhatsAppLogo } from "@/ui/WhatsAppLogo.jsx";
import { BarState } from "../BarState.jsx";
import { kindHref } from "./departments.js";
import { KindsRail } from "./KindsRail.jsx";
import styles from "./RackBar.module.css";

/** Kinds named in the bar itself; the rest are under Shop. */
const NAMED = 5;

/** The closet, small: its doors open with the menu. */
function Doors() {
  return (
    <svg className={styles.doors} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M3.75 3.75h16.5v16H3.75zM5.5 19.75v1.5M18.5 19.75v1.5" />
      <path className={styles.inside} d="M4 8.25h16M12 8.25v1.6l-3.6 2.9h7.2L12 9.85" />
      <path className={styles.left} d="M3.75 3.75H12v16H3.75zM10 11v2" />
      <path className={styles.right} d="M12 3.75h8.25v16H12zM14 11v2" />
    </svg>
  );
}

/**
 * @param {{ world: import("@/worlds/schema.js").World,
 *           departments: import("@/lib/rack-data.js").StockedDepartment[] }} props
 */
export function RackBar({ world, departments }) {
  const zones = world.delivery?.zones ?? [];
  const cash = zones.filter((z) => z.cod);
  const wa = waLink(world.contact.whatsapp, `Namaste ${world.brand.name}, a question:`);
  return (
    <>
      <aside className={styles.facts} aria-label="Good to know">
        <ul>
          {cash.length ? <li>Cash on delivery{cash.length < zones.length ? ` in ${cash[0].label}` : ""}</li> : null}
          {zones[0]?.eta ? <li>At your door in {zones[0].eta}</li> : null}
          <li className={styles.now}>
            <span data-when="open">
              Shop open until <span className="clock-until" />
            </span>
            <span data-when="closed-later">
              Order any time, shop opens <span className="clock-opens" />
            </span>
            <span data-when="closed">Order any time</span>
            <span data-when="nojs">Order any time</span>
          </li>
        </ul>
      </aside>

      <header className={styles.bar} data-bar>
        <Link href="/" className={styles.logo}>
          <Mark path={world.brand.mark} className={styles.mark} />
          <span>{world.brand.name}</span>
        </Link>

        <nav aria-label="Shop" className={styles.nav}>
          <button type="button" className={`${styles.link} ${styles.shop}`} popoverTarget="shop-menu">
            <Doors />
            Shop
          </button>
          {/* a browser without popovers */}
          <Link href="/shop" className={`${styles.link} ${styles.plain}`}>
            Shop
          </Link>
          {departments.slice(0, NAMED).map((d) => (
            <Link key={d.id} href={kindHref(d)} data-rail={d.id} className={`${styles.link} ${styles.kind}`} prefetch={false}>
              {d.name}
            </Link>
          ))}
          {wa ? (
            <a href={wa} rel="noopener" className={`${styles.link} ${styles.ask}`}>
              <WhatsAppLogo />
              Ask on WhatsApp
            </a>
          ) : null}
          <BagCount className={styles.bag} labelClassName={styles.bagLabel} badgeClassName={styles.badge} />
        </nav>

        <nav id="shop-menu" popover="auto" className={styles.menu} aria-label="Shop by kind">
          <KindsRail kinds={departments} />
          <p className={styles.every}>
            <Link href="/shop" prefetch={false}>
              See everything
            </Link>
          </p>
        </nav>
        <Suspense fallback={null}>
          <BarState />
        </Suspense>
      </header>
    </>
  );
}
