/**
 * One shop: address, landmark, weekly hours, and the four ways to reach it.
 * The clock-true status shows only for the primary shop (the inline clock
 * script carries one shop's hours); other shops show their weekly hours.
 */

import { DAYS, summariseWeek, toMinutes } from "@/lib/hours.js";
import { waLink } from "@/lib/whatsapp.js";
import { directionsHref, telHref, viberHref } from "@/ui/hrefs.js";
import { imgSources } from "@/ui/img.js";
import { ShopStatus } from "./ShopStatus.jsx";
import styles from "./VisitCard.module.css";

const DAY_LABEL = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" };

/**
 * `compact` is the roof card (STORYBOARD B7): a captioned 358×160 photo crop,
 * the story title, the week on one line and the legal seller, so it fits the
 * lower 450 px of a 780 screen. `wide` is the visit page's: where on one side,
 * when (the week drawn as lengths of the bar, today marked) on the other.
 * @param {{ world: import("@/worlds/schema.js").World, location: import("@/worlds/schema.js").Location,
 *           primary?: boolean, headingLevel?: 2 | 3, compact?: boolean, wide?: boolean, title?: string }} props
 */
export function VisitCard({ world, location, primary = false, headingLevel = 2, compact = false, wide = false, title }) {
  const hours = world.hours[location.code];
  const H = headingLevel === 2 ? "h2" : "h3";
  const tel = telHref(location.phone);
  const viber = viberHref(world.contact.viber);
  const wa = waLink(world.contact.whatsapp, `Namaste ${world.brand.name}, a question about the ${location.name}:`);
  const id = `shop-${location.code}`;
  const spans = DAYS.flatMap((d) => hours[d]).map(([a, b]) => [toMinutes(a), toMinutes(b)]);
  const from = Math.min(...spans.map(([a]) => a));
  const length = Math.max(...spans.map(([, b]) => b)) - from;
  const share = (/** @type {number} */ minutes) => `${Math.round((minutes / length) * 1000) / 10}%`;

  return (
    <article className={`${styles.card} ${compact ? styles.compact : ""} ${wide ? styles.wide : ""}`} aria-labelledby={id}>
      {location.shopFrontPhoto ? (
        <figure className={styles.figure}>
          {/* eslint-disable-next-line @next/next/no-img-element -- owner's real shop photo, untinted */}
          <img className={styles.photo} {...imgSources(location.shopFrontPhoto, "(max-width: 63.99rem) 100vw, 40rem")} alt={`The shop front on ${location.street}`} loading="lazy" />
          {compact ? <figcaption className="mono">The real one: {location.street}</figcaption> : null}
        </figure>
      ) : null}
      <H id={id} className={styles.title}>
        {title ?? location.name}
      </H>
      <p>
        {location.street}, {location.city}
        {location.landmark ? (
          <>
            <br />
            <span className={styles.landmark}>{location.landmark}</span>
          </>
        ) : null}
      </p>
      {primary ? <ShopStatus location={location} /> : null}
      {compact ? (
        <p className="mono">
          {summariseWeek(hours)}
          <br />
          Sold by {world.legal?.name ?? world.brand.name}
        </p>
      ) : (
      <table className={styles.hours}>
        <caption className="visually-hidden">Opening hours, Nepal time</caption>
        <tbody>
          {DAYS.map((day) => (
            <tr key={day}>
              <th scope="row" className="mono">
                {DAY_LABEL[day]}
              </th>
              {wide ? (
                <td className={styles.week} aria-hidden="true">
                  {hours[day].map(([a, b]) => (
                    <span key={a} style={{ left: share(toMinutes(a) - from), width: share(toMinutes(b) - toMinutes(a)) }} />
                  ))}
                </td>
              ) : null}
              <td>{hours[day].length ? hours[day].map(([a, b]) => `${a}–${b}`).join(", ") : "Closed"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      )}
      <ul className={styles.actions}>
        <li>
          <a href={directionsHref(location)} rel="noopener">
            Get directions
          </a>
        </li>
        {tel ? (
          <li>
            <a href={tel}>Call the shop</a>
          </li>
        ) : null}
        {wa ? (
          <li>
            <a href={wa} rel="noopener">
              WhatsApp
            </a>
          </li>
        ) : null}
        {viber ? (
          <li>
            <a href={viber}>Viber</a>
          </li>
        ) : null}
      </ul>
    </article>
  );
}
