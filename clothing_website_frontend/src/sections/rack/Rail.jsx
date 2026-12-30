/**
 * One rail of one kind of garment (ADR 0022–0024), running away from you, the
 * first piece turned to face you. The clothes are the store's own cut-out
 * photos on one steel bar; beside them, on the wall, is the shop: price, live
 * sizes, Add to Bag and WhatsApp (the same Dock as the piece page).
 * Server-rendered complete, at rest; RackEngine adds the motion and, where the
 * device can, real cloth (src/scenes/rack/cloth.js).
 *
 * A piece without a cut-out hangs as a photo print clipped to the bar.
 * Without JS the same list is a flat rail you scroll sideways, every piece with
 * its own buttons (CSS `scripting: none`).
 */

import Link from "next/link";
import { ViewTransition } from "react";
import { Dock } from "@/features/dock/Dock.jsx";
import { RackEngine, slot } from "@/scenes/rack/index.js";
import { imgSources, SHADOW_WIDTH, sized } from "@/ui/img.js";
import { Sides } from "@/ui/Sides.jsx";
import { kindHref } from "./departments.js";
import styles from "./Rail.module.css";

/**
 * What the browser should fetch: large for the garment in front, small for the queue.
 * FRONT is --gw of Rail.module.css as the browser can work it out before any CSS: a
 * guess that is too wide fetches a photo twice the size (ADR 0032).
 */
export const FRONT = "(max-width: 63.99rem) min(94vw, 80vh - 334px), min(48vw, 73.6vh - 77px)";
export const QUEUE = "(max-width: 63.99rem) 200px, 300px";

export const two = (/** @type {number} */ n) => String(n).padStart(2, "0");

/** @param {{ d: string }} props */
export function Arrow({ d }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

/**
 * The garment, hanging. Its photo is never tinted, filtered or covered (law 4).
 * @param {{ piece: import("@/lib/contracts.js").PieceDTO, front: boolean, eager: boolean }} props
 */
function Garment({ piece, front, eager }) {
  const cut = piece.cutout;
  if (!cut) {
    const photo = piece.images[0] ?? null;
    return (
      <span className={styles.print}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4)
          <img {...imgSources(photo.url, front ? FRONT : QUEUE)} alt="" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? (front ? "high" : "low") : "auto"} decoding="async" draggable={false} />
        ) : (
          <span className={styles.coming}>Photo coming</span>
        )}
      </span>
    );
  }
  // the fixtures carry a 600 px copy; an uploaded cut-out is resized on the way out
  const sources = cut.small
    ? { src: cut.url, srcSet: `${cut.small} 600w, ${cut.url} ${cut.w ?? 1200}w`, sizes: front ? FRONT : QUEUE }
    : imgSources(cut.url, front ? FRONT : QUEUE);
  return (
    <>
      {cut.shadow ? (
        <span className={styles.cast} style={{ backgroundImage: `url("${sized(cut.shadow, 400)}")` }} />
      ) : (
        <span className={`${styles.cast} ${styles.made}`} style={{ maskImage: `url("${sized(cut.url, SHADOW_WIDTH)}")` }} />
      )}
      {/* the same garment on its own page: the browser carries it over (ADR 0026) */}
      <ViewTransition name={`garment-${piece.slug}`} default="none" share="auto">
        {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4); also the cloth's texture */}
        <img
          className={styles.cut}
          {...sources}
          alt=""
          width={cut.w ?? undefined}
          height={cut.h ?? undefined}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? (front ? "high" : "low") : "auto"} // the queue waits for the piece in front (LCP)
          decoding="async"
          draggable={false}
          data-cloth-photo
          data-front={front ? FRONT : undefined}
        />
      </ViewTransition>
    </>
  );
}

/**
 * All of a kind on its own page (ADR 0043): also those with no cut-out photo yet, which can't hang here.
 * @param {{ kind: import("@/lib/rack-data.js").StockedDepartment, className?: string }} props
 */
export function SeeAll({ kind, className }) {
  const count = kind.pieces.length + kind.unhung.length;
  return count > 1 ? (
    <p className={className}>
      <Link href={kindHref(kind)} prefetch={false} aria-label={`See all ${count} ${kind.name.toLowerCase()}`}>
        See all {count}
      </Link>
    </p>
  ) : null;
}

/**
 * Under the shop: previous, a mark per piece, next; and the way to all of them. The rail and the table share it.
 * @param {{ kind: import("@/lib/rack-data.js").StockedDepartment, on?: string }} props
 */
export function Stepping({ kind, on = "on the rail" }) {
  const { name, pieces } = kind;
  return (
    <>
      {pieces.length > 1 ? (
        <div className={styles.controls} data-controls>
          <button type="button" className={styles.step} data-prev disabled aria-label={`Previous in ${name}`}>
            <Arrow d="M15 5L8 12l7 7" />
          </button>
          <div className={styles.knots} role="group" aria-label={`${name} ${on}`}>
            {pieces.map((p, i) => (
              <button key={p.slug} type="button" className={styles.knot} data-knot aria-label={p.name} aria-current={i === 0 ? "true" : undefined} />
            ))}
          </div>
          <button type="button" className={styles.step} data-next aria-label={`Next in ${name}`}>
            <Arrow d="M9 5l7 7-7 7" />
          </button>
        </div>
      ) : null}
      <SeeAll kind={kind} className={styles.also} />
    </>
  );
}

/**
 * @param {{ department: import("@/lib/rack-data.js").StockedDepartment, world: import("@/worlds/schema.js").World,
 *           host: string, side?: "left" | "right", first?: boolean }} props
 *   side = where the front garment hangs; first = the page's opening rail (stock loads at once)
 */
export function Rail({ department, world, host, side = "left", first = false }) {
  const { id, name, pieces } = department;
  const n = pieces.length;
  return (
    <section
      id={id}
      className={styles.rack}
      data-side={side}
      data-first={first ? "" : undefined}
      aria-labelledby={`${id}-title`}
      data-rack
    >
      <h2 id={`${id}-title`} className={styles.lettering}>
        {name}
      </h2>
      <div className={styles.rod} aria-hidden="true" data-rod />
      <div className={styles.stay} aria-hidden="true" />

      <ol className={styles.pieces}>
        {pieces.map((piece, i) => {
          const at = slot(i);
          const colour = piece.colours[0] ?? null;
          return (
            <li key={piece.slug} data-name={piece.name} data-slug={piece.slug} data-on={i === 0 ? "" : undefined} className={styles.piece}>
              <Link
                href={`/piece/${piece.slug}`}
                className={styles.hang}
                style={/** @type {any} */ ({ "--s": at.s, "--turn": at.turn, "--n": i, zIndex: at.z })}
                aria-label={`${piece.name}${colour ? `, ${colour.name}` : ""}: photos and details`}
                prefetch={false}
                draggable={false}
                data-hang
              >
                <span className={styles.drop}>
                  <Garment piece={piece} front={i === 0} eager={first} />
                </span>
              </Link>

              <div className={styles.tag} data-tag data-block data-slot={first && i === 0 ? "hero" : undefined}>
                <div className={styles.card}>
                  <div className={styles.index}>
                    <span>
                      {two(i + 1)} / {two(n)}
                    </span>
                    {colour ? <span>{piece.colours.length > 1 ? `${piece.colours.length} colours` : colour.name}</span> : null}
                    {piece.cutout?.back ? <Sides name={piece.name} className={styles.sides} photo={imgSources(piece.cutout.back, FRONT)} /> : null}
                  </div>
                  <Dock piece={piece} world={world} host={host} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <Stepping kind={department} />
      <RackEngine />
    </section>
  );
}
