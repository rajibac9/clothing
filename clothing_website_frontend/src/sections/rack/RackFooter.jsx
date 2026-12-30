/**
 * The end of a Rack store (ADR 0041): the bar again, with an empty hanger for each
 * kind of clothes, then the shop, how to reach it, how buying works, and the name
 * as wide as the page. All of it is the store's own data; what it hasn't got isn't mentioned.
 */

import Link from "next/link";
import { LegalBlock } from "@/features/legal/LegalBlock.jsx";
import { mainZone } from "@/lib/delivery.js";
import { summariseWeek } from "@/lib/hours.js";
import { widthOf } from "@/lib/letters.js";
import { waLink } from "@/lib/whatsapp.js";
import { directionsHref, telHref } from "@/ui/hrefs.js";
import { Mark } from "@/ui/Mark.jsx";
import { kindHref } from "./departments.js";
import { Hanger } from "./Hanger.jsx";
import styles from "./RackFooter.module.css";

/**
 * @param {{ world: import("@/worlds/schema.js").World,
 *           departments: import("@/lib/rack-data.js").StockedDepartment[] }} props
 */
export function RackFooter({ world, departments }) {
  const wa = waLink(world.contact.whatsapp, `Namaste ${world.brand.name}, a question:`);
  const near = mainZone(world.delivery?.zones);
  const many = world.locations.length > 1;
  return (
    <footer className={styles.footer} data-tone="ink" data-rack-footer>
      <nav aria-labelledby="footer-shop" className={styles.kinds}>
        <h2 id="footer-shop">Something for every hanger</h2>
        <ul style={/** @type {any} */ ({ "--n": departments.length })}>
          {departments.map((d) => (
            <li key={d.id}>
              <Link href={kindHref(d)} prefetch={false}>
                <Hanger className={styles.hanger} />
                <span className={styles.kind}>{d.name}</span>
                <span className={styles.count}>
                  {d.pieces.length + d.unhung.length}
                  <span className="visually-hidden"> pieces</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className={styles.columns}>
        <section aria-labelledby="branches-title">
          <h2 id="branches-title">{many ? "The shops" : "The shop"}</h2>
          <ul className={styles.shops}>
            {world.locations.map((loc) => (
              <li key={loc.code}>
                {many ? <strong>{loc.name}</strong> : null}
                <span>
                  {loc.street}, {loc.city}
                </span>
                {loc.landmark ? <span>{loc.landmark}</span> : null}
                <span>{summariseWeek(world.hours[loc.code])}</span>
                <a href={directionsHref(loc)} rel="noopener" target="_blank">
                  Directions<span className="visually-hidden"> to the {loc.name} (opens Google Maps)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="ask-title">
          <h2 id="ask-title">Ask us</h2>
          <ul className={styles.links}>
            {wa ? (
              <li>
                <a href={wa} rel="noopener">
                  WhatsApp {world.contact.whatsapp}
                </a>
              </li>
            ) : null}
            {world.contact.email ? (
              <li>
                <a href={`mailto:${world.contact.email}`}>{world.contact.email}</a>
              </li>
            ) : null}
            {world.locations.filter((l) => telHref(l.phone)).map((l) => (
              <li key={l.code}>
                <a href={/** @type {string} */ (telHref(l.phone))}>Call {l.phone}</a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="buying-title">
          <h2 id="buying-title">Buying</h2>
          <ul className={styles.links}>
            {near ? (
              <li>
                <Link href="/delivery">
                  Delivery and returns
                </Link>
              </li>
            ) : null}
            <li>
              <Link href="/bag">Your bag</Link>
            </li>
            <li>
              <Link href="/visit">Try it on in the shop</Link>
            </li>
          </ul>
        </section>

        <LegalBlock world={world} returns={false} />
      </div>

      <p className={styles.wordmark} style={/** @type {any} */ ({ "--wide": widthOf(world.brand.name, -0.05) })}>
        {world.brand.name}
      </p>
      <div className={styles.last}>
        <p className={styles.owner}>
          <Mark path={world.brand.mark} className={styles.mark} />© {world.legal?.name ?? world.brand.name}
        </p>
        {world.demo ? (
          <p data-demo>
            Sample photos and films of real clothes ·{" "}
            <Link href="/credits">Photo credits</Link>
          </p>
        ) : null}
      </div>
    </footer>
  );
}
