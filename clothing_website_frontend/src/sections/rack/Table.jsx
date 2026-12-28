/**
 * What can't hang, standing (ADR 0030): shoes, sandals, bags, hats and belts on
 * a round table that turns, the first one in front and the rest round the edge
 * behind it. The table hangs on wires from the same ceiling as the rails, in the
 * same light, and the shop beside it is the same Dock, so a store reads as one
 * room. Server-rendered complete, at rest; RackEngine adds the turning and, where
 * the device can, the 3D (src/scenes/table/).
 *
 * The tag, the marks and the lettering are the rail's (Rail.module.css). Without
 * JS the same list is a flat shelf you scroll sideways, every piece with its own
 * buttons.
 */

import Link from "next/link";
import { ViewTransition } from "react";
import { Dock } from "@/features/dock/Dock.jsx";
import { RackEngine, seat, seatsFor } from "@/scenes/rack/index.js";
import { imgSources, SHADOW_WIDTH, sized } from "@/ui/img.js";
import { Disc } from "./Disc.jsx";
import { QUEUE, Stepping, two } from "./Rail.jsx";
import rail from "./Rail.module.css";
import styles from "./Table.module.css";

/** As Rail.jsx, for --gw of Table.module.css. */
const FRONT = "(max-width: 63.99rem) 88vw, min(48vw, 73.6vh - 77px)";

/**
 * The thing, standing. Its photo is never tinted, filtered or covered (law 4).
 * @param {{ piece: import("@/lib/contracts.js").PieceDTO, front: boolean, eager: boolean }} props
 */
function Thing({ piece, front, eager }) {
  const cut = piece.cutout;
  const load = /** @type {const} */ ({ loading: eager ? "eager" : "lazy", fetchPriority: eager ? (front ? "high" : "low") : "auto", decoding: "async" });
  if (!cut) {
    const photo = piece.images[0] ?? null;
    return (
      <span className={styles.print}>
        {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4) */}
        {photo ? <img {...imgSources(photo.url, front ? FRONT : QUEUE)} alt="" {...load} draggable={false} /> : <span className={rail.coming}>Photo coming</span>}
      </span>
    );
  }
  const sources = cut.small
    ? { src: cut.url, srcSet: `${cut.small} 600w, ${cut.url} ${cut.w ?? 1200}w`, sizes: front ? FRONT : QUEUE }
    : imgSources(cut.url, front ? FRONT : QUEUE);
  return (
    <>
      <span className={styles.touch} style={{ maskImage: `url("${cut.shadow ?? sized(cut.url, SHADOW_WIDTH)}")` }} />
      {/* the same thing on its own page: the browser carries it over (ADR 0026) */}
      <ViewTransition name={`garment-${piece.slug}`} default="none" share="auto">
        {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4); also the 3D table's texture */}
        <img
          className={styles.cut}
          {...sources}
          alt=""
          width={cut.w ?? undefined}
          height={cut.h ?? undefined}
          {...load}
          draggable={false}
          data-cloth-photo
          data-front={front ? FRONT : undefined}
        />
      </ViewTransition>
    </>
  );
}

/**
 * @param {{ department: import("@/lib/rack-data.js").StockedDepartment, world: import("@/worlds/schema.js").World,
 *           host: string, side?: "left" | "right", first?: boolean }} props as Rail
 */
export function Table({ department, world, host, side = "left", first = false }) {
  const { id, name, pieces, unhung } = department;
  const seats = seatsFor(pieces.length);
  return (
    <section
      id={id}
      className={`${rail.rack} ${styles.table}`}
      data-side={side}
      data-first={first ? "" : undefined}
      aria-labelledby={`${id}-title`}
      data-table
    >
      <h2 id={`${id}-title`} className={rail.lettering}>
        {name}
      </h2>
      <Disc />

      <ol className={rail.pieces}>
        {pieces.map((piece, i) => {
          const at = seat(i <= seats / 2 ? i : i - seats, seats);
          const colour = piece.colours[0] ?? null;
          return (
            <li key={piece.slug} data-name={piece.name} data-slug={piece.slug} data-on={i === 0 ? "" : undefined} className={rail.piece}>
              <Link
                href={`/piece/${piece.slug}`}
                className={styles.thing}
                style={/** @type {any} */ ({ "--s": at.s, "--seat-x": at.sx, "--turn": at.turn, zIndex: at.z })}
                aria-label={`${piece.name}${colour ? `, ${colour.name}` : ""}: photos and details`}
                prefetch={false}
                draggable={false}
                data-thing
              >
                <Thing piece={piece} front={i === 0} eager={first} />
              </Link>

              <div className={rail.tag} data-tag data-block data-slot={first && i === 0 ? "hero" : undefined}>
                <div className={rail.card}>
                  <p className={rail.index}>
                    <span>
                      {two(i + 1)} / {two(pieces.length)}
                    </span>
                    {colour ? <span>{piece.colours.length > 1 ? `${piece.colours.length} colours` : colour.name}</span> : null}
                  </p>
                  <Dock piece={piece} world={world} host={host} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <Stepping name={name} pieces={pieces} unhung={unhung} on="on the table" />
      <RackEngine stage="table" />
    </section>
  );
}
