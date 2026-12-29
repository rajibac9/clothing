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
import styles from "./RackFooter.module.css";

/** A wire hanger with nothing on it. */
function Hanger() {
  return (
    <svg className={styles.hanger} viewBox="0 0 120 74" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M53 9.5a7.5 7.5 0 1 1 11 6.6c-2.6 1.4-4 3-4 6.4v6.5" />
      <path d="M60 29 8.6 60.4c-4 2.5-2.4 8.6 2.4 8.6h98c4.8 0 6.4-6.1 2.4-8.6Z" />
    </svg>
  );
}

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
              <Link href={`/#${d.id}`} prefetch={false}>
                <Hanger />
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
                  Directions<span className="visually-hidden"> to the {loc.name} (opens a map)</span>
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
                <Link href="/#delivery">
                  Delivery: {near.label} in {near.eta}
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

        <LegalBlock world={world} />
      </div>

      <p className={styles.wordmark} style={/** @type {any} */ ({ "--wide": widthOf(world.brand.name, -0.05) })}>
        {world.brand.name}
      </p>
      <div className={styles.last}>
        {world.brand.nameNe ? <p lang="ne">{world.brand.nameNe}</p> : null}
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
