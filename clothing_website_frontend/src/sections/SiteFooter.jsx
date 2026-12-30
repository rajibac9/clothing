/**
 * Footer on every page (STORYBOARD B9). What it holds and in what order is
 * the store's profile (BIBLE §10): streetwear and formal are rooms → legal;
 * traditional and womenswear are colophon → branches → rooms → legal. The
 * colophon is the owner's own line (`world.colophon`); without it there is
 * no colophon, never an invented one. Tailor shows only when the store
 * enables the atelier; numbers follow what is shown. A demo store (ADR 0018)
 * says so on every page, last, with a link to the photo credits.
 */

import Link from "next/link";
import { LegalBlock } from "@/features/legal/LegalBlock.jsx";
import { summariseWeek } from "@/lib/hours.js";
import { directionsHref } from "@/ui/hrefs.js";
import { B_SHUTTER } from "@/worlds/stories/b-shutter/index.js";
import { resolveProfile } from "@/worlds/stories/b-shutter/profiles.js";
import styles from "./SiteFooter.module.css";

/**
 * Rooms to show, numbered.
 * @param {import("@/worlds/schema.js").World} world
 * @param {import("@/lib/contracts.js").CollectionRef | null} rail
 * @returns {{ id: string, label: string, href: string }[]}
 */
export function footerRooms(world, rail) {
  return B_SHUTTER.rooms
    .map((room) => {
      if (room.needs === "atelier" && !world.rooms?.atelier?.enabled) return null;
      const href = room.id === "rail" ? (rail ? `/collection/${rail.slug}` : null) : room.href;
      return href ? { id: room.id, label: room.label, href } : null;
    })
    .filter((r) => r !== null)
    .map((r, i) => ({ ...r, label: `${String(i + 1).padStart(2, "0")} ${r.label}` }));
}

/**
 * The footer parts this store shows, in order: the profile's list minus
 * anything the store has no data for.
 * @param {import("@/worlds/schema.js").World} world
 * @returns {import("@/worlds/stories/b-shutter/profiles.js").FooterPart[]}
 */
export function footerParts(world) {
  return resolveProfile(world).footer.filter((part) => {
    if (part === "colophon") return Boolean(world.colophon);
    if (part === "branches") return world.locations.length > 0;
    return true;
  });
}

/**
 * @param {{ world: import("@/worlds/schema.js").World,
 *           rail: import("@/lib/contracts.js").CollectionRef | null }} props
 *   The Rack's stores have their own footer (rack/RackFooter.jsx, ADR 0041)
 */
export function SiteFooter({ world, rail }) {
  /** @type {Record<import("@/worlds/stories/b-shutter/profiles.js").FooterPart, () => React.ReactNode>} */
  const render = {
    colophon: () => (
      <p key="colophon" className={styles.colophon}>
        {world.colophon}
      </p>
    ),
    branches: () => (
      <section key="branches" aria-labelledby="branches-title" className={styles.branches}>
        <h2 id="branches-title" className="mono">
          {world.locations.length === 1 ? "The shop" : "The shops"}
        </h2>
        <ul>
          {world.locations.map((loc) => (
            <li key={loc.code}>
              <span className={styles.branchName}>{loc.name}</span>
              <span>
                {loc.street}, {loc.city}
              </span>
              <span className="mono">{summariseWeek(world.hours[loc.code])}</span>
              <a href={directionsHref(loc)} className={styles.branchLink} rel="noopener" target="_blank">
                Directions<span className="visually-hidden"> to the {loc.name} (opens Google Maps)</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    ),
    rooms: () => (
      <nav key="rooms" aria-label="Rooms" className={`mono ${styles.rooms}`}>
        {footerRooms(world, rail).map((r) => (
          <Link key={r.id} href={r.href}>
            {r.label}
          </Link>
        ))}
      </nav>
    ),
    legal: () => <LegalBlock key="legal" world={world} />,
  };
  return (
    <footer className={`frame ${styles.footer}`} data-tone="ink">
      {footerParts(world).map((part) => render[part]())}
      {world.demo ? (
        <p className={`mono ${styles.demo}`} data-demo>
          Demo store · sample photos and films of real clothes ·{" "}
          <Link href="/credits" className={styles.demoLink}>
            Photo credits
          </Link>
        </p>
      ) : null}
    </footer>
  );
}
