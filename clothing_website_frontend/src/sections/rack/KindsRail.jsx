/**
 * Every kind of clothes on one short bar, each kind by its own first garment
 * (ADR 0027); what can't hang stands on a little shelf wired to it (ADR 0030).
 * The way in from anywhere: the bar's Shop menu, an empty bag, the visit page. Server only; plain links.
 */

import Link from "next/link";
import { sized } from "@/ui/img.js";
import { kindHref } from "./departments.js";
import styles from "./KindsRail.module.css";

/** @typedef {import("@/lib/rack-data.js").StockedDepartment} Kind */

/** @param {{ kinds: Kind[] }} props */
export function KindsRail({ kinds }) {
  return (
    <ul className={styles.kinds} style={/** @type {any} */ ({ "--n": kinds.length, "--few": kinds.length % 4 === 1 ? 3 : 4 })}>
      {kinds.map((k, i) => {
        const cut = k.pieces.find((p) => p.cutout)?.cutout;
        const photo = cut ? (cut.small ?? sized(cut.url, 400)) : k.pieces[0]?.images[0] ? sized(k.pieces[0].images[0].url, 400) : null;
        const count = k.pieces.length + k.unhung.length;
        return (
          <li key={k.id} className={styles.kind} data-stands={k.stands ? "" : undefined} style={/** @type {any} */ ({ "--i": i })}>
            <Link href={kindHref(k)} data-rail={k.id} className={styles.link} prefetch={false} aria-label={`${k.name}, ${count} ${count === 1 ? "piece" : "pieces"}`}>
              {photo ? (
                <span className={styles.spot}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4) */}
                  <img className={styles.cut} src={photo} alt="" width={400} height={500} loading="lazy" decoding="async" />
                </span>
              ) : null}
              <span className={styles.name}>
                {k.name} <span className={styles.count}>{count}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
