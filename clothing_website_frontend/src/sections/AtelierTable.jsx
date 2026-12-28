/**
 * The tailor's table (K06): B4a on the home walk of atelier stores and the
 * /atelier room. Recipe `offset-5-7` (BIBLE §10): the plate in columns 1–5,
 * the process caption in 7–12; on phone the plate is a full-width band with
 * the caption below. Never a station, never a garment, never a price.
 */

import Link from "next/link";
import { Plate } from "@/scenes/index.js";
import { CROPS, PLATES } from "@/worlds/stories/b-shutter/plates.js";
import styles from "./AtelierTable.module.css";

/**
 * @param {{ world: import("@/worlds/schema.js").World, uid: string,
 *           src?: import("@/worlds/stories/plate-manifest.js").PlateSrc,
 *           headingLevel?: 1 | 2, more?: { href: string, label: string } | null }} props
 */
export function AtelierTable({ world, uid, src, headingLevel = 2, more = null }) {
  const H = headingLevel === 1 ? "h1" : "h2";
  const city = world.locations[0]?.city;
  const plate = src ? { ...PLATES.P7, src } : PLATES.P7;
  return (
    <section className={`frame offset-5-7 ${styles.body}`} aria-labelledby={`${uid}-title`}>
      <figure className={styles.figure} aria-hidden="true">
        <span className={styles.inner}>
          <Plate plate={plate} crops={CROPS.table} uid={uid} />
        </span>
      </figure>
      <div className={styles.text}>
        <p className="mono">The tailor&apos;s table</p>
        <H id={`${uid}-title`} className={styles.title}>
          {city ? `Cut and sewn in ${city}.` : "Cut and sewn here."}
        </H>
        {more ? (
          <p>
            <Link href={more.href} className={styles.more}>
              {more.label}
            </Link>
          </p>
        ) : null}
      </div>
    </section>
  );
}
