/**
 * Shoes on a big wheel (ADR 0031): one large in focus, the next climbing the
 * circle from the left, the last going over the top. You turn it by the ridged
 * wheel underneath, or by the shoes. Name and price stand top left, sizes and
 * buttons bottom right, and they are the same Dock as on every rail.
 * Server-rendered complete, at rest; RackEngine adds the turning
 * (src/scenes/orbit/). Plain photos and CSS on every device.
 *
 * Without JS the same list is a flat shelf you scroll sideways, every pair with
 * its own buttons.
 */

import Link from "next/link";
import { ViewTransition } from "react";
import { Dock } from "@/features/dock/Dock.jsx";
import { RackEngine, ridges, seatsFor, stand } from "@/scenes/rack/index.js";
import { imgSources } from "@/ui/img.js";
import styles from "./Orbit.module.css";
import { two } from "./Rail.jsx";
import rail from "./Rail.module.css";
import { Circles, Shade } from "./ShoeFloor.jsx";

/** How wide a shoe is seen, for the browser's choice of file; any of them may come into focus. */
const SIZES = "(max-width: 63.99rem) 88vw, 26vw";

/**
 * The shoe. Its photo is never tinted, filtered or covered (law 4); its shadow is behind it.
 * @param {{ piece: import("@/lib/contracts.js").PieceDTO, focus: boolean, eager: boolean }} props
 */
function Shoe({ piece, focus, eager }) {
  const cut = piece.cutout;
  const load = /** @type {const} */ ({ loading: eager ? "eager" : "lazy", fetchPriority: eager ? (focus ? "high" : "low") : "auto", decoding: "async" });
  if (!cut) {
    const photo = piece.images[0] ?? null;
    return (
      <span className={styles.print}>
        {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4) */}
        {photo ? <img {...imgSources(photo.url, SIZES)} alt="" {...load} draggable={false} /> : <span className={rail.coming}>Photo coming</span>}
      </span>
    );
  }
  const sources = cut.small ? { src: cut.url, srcSet: `${cut.small} 600w, ${cut.url} ${cut.w ?? 1200}w`, sizes: SIZES } : imgSources(cut.url, SIZES);
  return (
    <>
      <Shade />
      {/* the same shoe on its own page: the browser carries it over (ADR 0026) */}
      <ViewTransition name={`garment-${piece.slug}`} default="none" share="auto">
        {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4) */}
        <img className={styles.cut} {...sources} alt="" width={cut.w ?? undefined} height={cut.h ?? undefined} {...load} draggable={false} data-shoe-photo />
      </ViewTransition>
    </>
  );
}

/**
 * @param {{ department: import("@/lib/rack-data.js").StockedDepartment, world: import("@/worlds/schema.js").World,
 *           host: string, first?: boolean }} props as Rail
 */
export function Orbit({ department, world, host, first = false }) {
  const { id, name, pieces, unhung } = department;
  const n = pieces.length;
  const seats = seatsFor(n);
  return (
    <section
      id={id}
      className={`${rail.rack} ${styles.orbit}`}
      data-first={first ? "" : undefined}
      aria-labelledby={`${id}-title`}
      data-orbit
    >
      <h2 id={`${id}-title`} className={styles.title}>
        {name}
      </h2>
      <Circles wheel />

      <ol className={rail.pieces}>
        {pieces.map((piece, i) => {
          const p = stand(i <= seats / 2 ? i : i - seats);
          const colour = piece.colours[0] ?? null;
          return (
            <li key={piece.slug} data-name={piece.name} data-slug={piece.slug} data-on={i === 0 ? "" : undefined} className={styles.piece}>
              <Link
                href={`/piece/${piece.slug}`}
                className={styles.shoe}
                style={/** @type {any} */ ({ "--wheel-x": p.x, "--wheel-y": p.y, "--s": p.s, "--wheel-lean": p.lean, zIndex: p.z })}
                aria-label={`${piece.name}${colour ? `, ${colour.name}` : ""}: photos and details`}
                prefetch={false}
                draggable={false}
                data-thing
              >
                <Shoe piece={piece} focus={i === 0} eager={first} />
              </Link>

              <div className={styles.tag} data-tag data-block data-slot={first && i === 0 ? "hero" : undefined}>
                <p className={styles.index}>
                  {two(i + 1)} / {two(n)}
                </p>
                <Dock piece={piece} world={world} host={host} />
                <Link href={`/piece/${piece.slug}`} className={styles.details} prefetch={false} aria-label={`View details of ${piece.name}`}>
                  View details
                  <svg viewBox="0 0 16 10" width="16" height="10" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                    <path d="M0 5h14M10 1l4 4-4 4" />
                  </svg>
                </Link>
              </div>
            </li>
          );
        })}
      </ol>

      {n > 1 ? (
        <div className={styles.control} data-controls>
          <div
            className={styles.wheel}
            role="slider"
            tabIndex={0}
            aria-label={`Turn the wheel: ${name}`}
            aria-valuemin={1}
            aria-valuemax={n}
            aria-valuenow={1}
            aria-valuetext={`${pieces[0].name}, 1 of ${n}`}
            data-wheel
          >
            <span className={styles.drum}>
              {ridges(0).map((r, i) => (
                <i key={i} style={/** @type {any} */ ({ "--wheel-x": r.x, "--ridge-w": r.w })} data-ridge />
              ))}
            </span>
          </div>
          <p className={styles.legend} aria-hidden="true">
            <span>01</span>
            <span>Drag the wheel</span>
            <span>{two(n)}</span>
          </p>
        </div>
      ) : null}

      {unhung.length ? (
        <p className={styles.also}>
          Also here:{" "}
          {unhung.map((p, i) => (
            <span key={p.slug}>
              {i ? ", " : ""}
              <Link href={`/piece/${p.slug}`} prefetch={false}>
                {p.name}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
      <RackEngine stage="orbit" />
    </section>
  );
}
