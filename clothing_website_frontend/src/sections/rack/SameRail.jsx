/**
 * The rest of the rail a piece came from (ADR 0026), so a piece page is never a
 * dead end: the same kind of clothes on one bar, scrolled sideways. Server only.
 */

import Link from "next/link";
import { ViewTransition } from "react";
import { formatNPR } from "@/lib/npr.js";
import { imgSources } from "@/ui/img.js";
import { kindHref } from "./departments.js";
import styles from "./SameRail.module.css";

const SIZES = "(max-width: 63.99rem) 44vw, 17vw";

/** @param {{ rail: { id: string, name: string, path?: string, stands?: true, wheel?: true, pieces: import("@/lib/contracts.js").PieceSummary[] } | null }} props */
export function SameRail({ rail }) {
  if (!rail || rail.pieces.length === 0) return null;
  return (
    <section className={styles.same} aria-labelledby="same-rail" data-stands={rail.stands ? "" : undefined}>
      <header className={`frame ${styles.head}`}>
        <h2 id="same-rail" className={styles.title}>
          {rail.wheel ? `More ${rail.name.toLowerCase()}` : rail.stands ? "Also on this table" : "Also on this rail"}
        </h2>
        <Link href={kindHref(rail)} className={styles.all}>
          All {rail.name.toLowerCase()}
        </Link>
      </header>
      <ul className={styles.row}>
        {rail.pieces.map((p) => (
          <li key={p.slug} className={styles.piece}>
            <Link href={`/piece/${p.slug}`} className={styles.link} prefetch={false}>
              <ViewTransition name={`garment-${p.slug}`} default="none" share="auto">
                {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4) */}
                <img
                  className={styles.cut}
                  {...(p.cutout?.small ? { src: p.cutout.small } : imgSources(p.cutout?.url ?? "", SIZES))}
                  alt=""
                  width={400}
                  height={500}
                  loading="lazy"
                  decoding="async"
                />
              </ViewTransition>
              <span className={styles.name}>{p.name}</span>
              <span className={styles.price}>{formatNPR(p.price)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
